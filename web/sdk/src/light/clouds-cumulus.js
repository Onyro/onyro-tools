// WHAT IT DOES Raymarches a cloud layer between two altitudes over a curved Earth at reduced resolution, jittered every frame and accumulated with history reprojected by view direction, so a still view converges to a clean image and a turning camera stays cheap. The density is built the way freeborn's cumulus shader builds it: one tower per jittered 2D cell, smooth-min merged into banks, cauliflower lobes (hemispherical caps around Worley points) over rotated octaves, fine billowed bumps that boil upward, footprint LOD, and empty-space skipping from the distance bound. Lighting: doubling-step light march, multiple-scattering octaves, dual-lobe phase (silver linings), a soft powder term, upward sky-occlusion ambient, darker flat bases, warm gilding toward a low sun, aerial haze. A thin high layer (cirrus / altocumulus) and rain shafts are optional and cheap. A 256² cloud-shadow map is rendered for the ground. INTERFACE (drop-in for the existing createVolumeClouds) const vol = createVolumeClouds({ THREE, TSL, shared, scale = 0.5, steps = 40 }) shared: { cuLit, cuShade, cuGlow, fog, sunDir, under } — TSL uniform nodes or THREE.Color / THREE.Vector3 values (wrapped in uniforms here; read them back from vol.shared). vol.texture resolved clouds, vec4(premultiplied radiance, coverage): sky = sky * (1 - a) + rgb. Stable object, safe to bind once. vol.set(fit) { base, top, coverR[4], cover[4], tile, kind, litGain, shadeGain, worley, stretch, anvil, sigmaK, erode, dark, rows, flat, reach, glow, fineK, layer1 } plus the extras below. Unknown keys are ignored. Extras: lobes, lobeSize, soft, merge, boil, warmth, haze, maxDist, rain, wind:[x,z] (m/s), motion (0..1), time (number = frozen clock, null = live) layer1: { base, top, cover, sigma, stretch, rows, tile } or null. vol.overlay optional Mesh to add to the scene instead of compositing in the sky shader: it draws the clouds over everything already drawn, depth-tested per pixel where the ray enters the layer (renderOrder 5: after opaque, before transparent). vol.on(bool), vol.render(renderer, camera, scene?) once a frame, vol.reset(). With `scene`, objects on vol.occluderLayer (7) are drawn depth-only at cloud resolution and every ray stops at them, so a mountain inside the clouds hides the clouds behind it. Rays always stop at the ground. vol.measure(renderer, camera, n) -> Promise<ms per pass> (GPU timestamps when the renderer has trackTimestamp: true, else wall time), vol.setScale(0.5 | 0.35 | 0.25) vol.shadowAt(worldPosNode) -> TSL float, sun transmittance through the clouds at that point vol.dispose(), vol.info (noise build ms, frame count) Also exported: createCloudNoise(THREE) (shared 64³ noise), lobesNode(...) (cauliflower lobes). UNITS: metres. World y is up; the ground at the world origin is the top of the Earth, radius 6360 km, altitude h = y + (x² + z²) / 2R (exact to < 3 cm inside 80 km, and float-safe). CREDITS freeborn — cumulus shader, MIT, https://fragcoord.xyz/s/ciytgaml: towers per jittered cell, smin banks, cauliflower caps sqrt(1 - F1²/R²) over rotated octaves, boiling billows, footprint LOD, distance-bound skipping, MS octaves, upward sky occlusion. Ported from the technique list (methods re-implemented here in TSL). Athenaion (Leon Lin, MIT): Perlin-Worley noise, powder, flattening MS phase, adaptive march, doubling light march, darker bases, far-field thinning. procedural-clouds-threejs (Kingsley, MIT): Perlin-Worley shape noise, coverage by remap. ProceduralTerrains (ZyFou, MIT): cloud shadows from the slab mid-plane along the sun ray; erosion only across the soft threshold. tidewater's cloud shaders (MIT, after DRG Sky Pro): technique credit. Methods only: Schneider / Nubis (powder, height gradients, erosion, reprojection), Hillaire (energy-conserving integration, MS approximation), Wrenninge (MS octaves), "hash without sine" (Dave Hoskins, MIT).

import { PLANET_R_M } from '../world/planet.js';
import { depthTexture } from '../speed/depth-mode.js';
import { notSkyDepth } from '../speed/depth-mode.js';
import { settleReady } from '../lens/settle-turns.js'; /* settle-stagger: one post-settle start a drawn frame (settle-turns.js) */
import { loadQuiet, reportsLoad } from '../lens/settled.js';   /* fix3-integrate: the one load contract (a cap is a failed load, never settled) */
import { LIGHT_BUDGET, lightLedger } from '../speed/light-admit.js';   /* one admission for the cloud march, its occlusion and its shadow on busy frames */
import { loopEnd } from '../speed/gpu-bounds.js';   /* a loop whose end comes from a uniform stops at a constant (loopEnd), so a garbage count never hangs the card */
const R_EARTH = PLANET_R_M;
const INV_2R = 1 / (2 * R_EARTH);

/*
 * THE MARCH'S BUDGET. Under the layer only the sky's pixels march, from where each ray
 * enters the base; with the eye inside (or within `near` m of) the layer EVERY pixel marches from the eye, down to the ground, through cloud at the shortest steps, and each lit step pays a light march.
 * So the march holds a hard cap on noise fetches per pixel (`samples`, counted by the weights below), its steps grow as that budget is spent, and in the layer a cheap path: fewer light taps,
 * a lower march resolution and an earlier opacity stop. cloudMarchBill() is the same arithmetic in JS.
 */
export const CLOUD_BUDGET = {
  stepsMax: 128,                 // the march's loop end, held by loopEnd (the uniform asks 80)
  samples: 640, samplesIn: 288,  // noise fetches a pixel may spend: under or over the layer / in it
  cheap: 5, cheapIn: 2,          // coarse light taps per lit step: outside / in the layer
  scaleIn: 0.35,                 // the march's resolution (share of the canvas) in the layer (0.5 outside)
  near: 150,                     // m: within this of the base or the top counts as in the layer
  stopT: 0.04, stopTIn: 0.08,    // the opacity stop (transmittance)
  grow: 2,                       // in the layer a step grows to (1 + grow) x as the budget is spent
  cost: { clear: 1, near: 3, thin: 7, lit: 10 },   // fetches per step: towers; + 2 lobe octaves; + detail; + detail and the lobed light tap (the coarse taps are added per tap)
};
/*
 * the march schedule of one frame: a converged still view (n > 96) marches every other frame; the 2 x 2 phase comes from the march count
 * . Returns { idle } or the next { n, nr, marches, blend, hasHist, phase }.
 */
export const CLOUD_PHASES = [[0, 0], [1, 1], [1, 0], [0, 1]];
export function cloudMarchStep({ frame, n, nr, marches }) {
  if (n > 96 && (frame & 1) === 1) return { idle: true };
  n++; nr++; return { idle: false, n, nr, marches: marches + 1, blend: Math.max(4 / n, 0.06), hasHist: nr > 4 ? 1 : 0, phase: CLOUD_PHASES[marches & 3] };
}
/** worst-case work per frame of the march (every pixel spends its whole budget; real frames spend far less): { px, perPx, fetches, msAt(gFetchesPerSecond) } */
export function cloudMarchBill({ width = 1440, height = 810, scale = 0.5, inLayer = false, steps = 80, capped = true } = {}) {
  const B = CLOUD_BUDGET, sc = inLayer && capped ? Math.min(scale, B.scaleIn) : scale;
  const px = Math.ceil(Math.max(4, Math.round(width * sc)) / 2) * Math.ceil(Math.max(4, Math.round(height * sc)) / 2);   // the 2x2 checkerboard: one pixel of four a frame
  const lit = B.cost.lit + (inLayer && capped ? B.cheapIn : B.cheap), n = Math.min(steps, B.stepsMax);
  const perPx = capped ? Math.min(n * lit, (inLayer ? B.samplesIn : B.samples) + lit) : n * (B.cost.lit + B.cheap);
  const fetches = px * perPx;
  return { scale: sc, px, perPx, fetches, msAt: (g) => +(fetches / (g * 1e9) * 1000).toFixed(2) };
}

// ---------------------------------------------------------------- shared noise (built once)
// 64³ RGBA8, tileable:  R = cauliflower caps sqrt(1 - F1²/R²) (4 cells per tile)
//                       G = Perlin-Worley (shape / overcast texture)
//                       B = Worley fbm (erosion detail)      A = gradient-noise fbm (billows, fibres)
const noiseCache = new WeakMap();
/* the 64^3 noise is worked out in steps, a z slice a step; createCloudNoise runs them at once, createCloudNoiseAsync in 8 ms slices (the page paints between) */
export function createCloudNoise(THREE, N = 64) { const g = cloudNoiseSteps(THREE, N); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
export async function createCloudNoiseAsync(THREE, N = 64, ms = 8) { const g = cloudNoiseSteps(THREE, N); let t = performance.now(), r = g.next(); while (!r.done) { if (performance.now() - t > ms) { await new Promise((q) => setTimeout(q, 0)); t = performance.now(); } r = g.next(); } return r.value; }
function* cloudNoiseSteps(THREE, N = 64) {
  if (noiseCache.has(THREE)) return noiseCache.get(THREE);
  const t0 = performance.now();
  const ih = (x, y, z, s) => {
    let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(s, 2654435761);
    n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296;
  };
  const feats = (C, seed) => {
    const f = new Float32Array(C * C * C * 3);
    for (let z = 0; z < C; z++) for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      const i = ((z * C + y) * C + x) * 3;
      f[i] = x + ih(x, y, z, seed); f[i + 1] = y + ih(x, y, z, seed + 1); f[i + 2] = z + ih(x, y, z, seed + 2);
    }
    return f;
  };
  const worley = (u, v, w, C, f) => {         // F1 in cell units, periodic in C
    const px = u * C, py = v * C, pz = w * C, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let d = 9;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const x = cx + i, y = cy + j, z = cz + k;
      const wx = (x % C + C) % C, wy = (y % C + C) % C, wz = (z % C + C) % C;
      const o = ((wz * C + wy) * C + wx) * 3;
      const dx = f[o] - wx + x - px, dy = f[o + 1] - wy + y - py, dz = f[o + 2] - wz + z - pz;
      const dd = dx * dx + dy * dy + dz * dz; if (dd < d) d = dd;
    }
    return Math.sqrt(d);
  };
  const G = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (u, v, w, P, seed) => {      // gradient noise, periodic in P
    const px = u * P, py = v * P, pz = w * P, x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz);
    const fx = px - x0, fy = py - y0, fz = pz - z0, sx = fade(fx), sy = fade(fy), sz = fade(fz);
    let r = 0;
    for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const g = G[Math.floor(ih(((x0 + i) % P + P) % P, ((y0 + j) % P + P) % P, ((z0 + k) % P + P) % P, seed) * 12)];
      const d = g[0] * (fx - i) + g[1] * (fy - j) + g[2] * (fz - k);
      r += d * (i ? sx : 1 - sx) * (j ? sy : 1 - sy) * (k ? sz : 1 - sz);
    }
    return r;
  };
  const f4 = feats(4, 11), f8 = feats(8, 21), f16 = feats(16, 31);
  const ch = [new Float32Array(N ** 3), new Float32Array(N ** 3), new Float32Array(N ** 3), new Float32Array(N ** 3)];
  for (let z = 0, n = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, n++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
    const w4 = worley(u, v, w, 4, f4), w8 = worley(u, v, w, 8, f8), w16 = worley(u, v, w, 16, f16);
    const cap = Math.max(0, 1 - (w4 / 0.62) ** 2);          // distinct domes, crevices between (R ≈ 0.6 cell)
    ch[0][n] = Math.sqrt(cap);
    let pf = 0, a = 1;
    for (let o = 0, P = 4; o < 4; o++, P *= 2, a *= 0.5) pf += a * perlin(u, v, w, P, 101 + o);
    const wf = 0.625 * (1 - w4) + 0.25 * (1 - w8) + 0.125 * (1 - w16);
    const p01 = pf * 0.5 + 0.5;
    ch[1][n] = (p01 - (wf - 1)) / (1 - (wf - 1));             // remap(perlin, wfbm - 1, 1, 0, 1)
    ch[2][n] = 0.625 * (1 - w8) + 0.25 * (1 - w16) + 0.125 * (1 - worley(u, v, w, 4, f4) * 0.5 - 0.5 * w16);
    let g = 0; a = 1;
    for (let o = 0, P = 8; o < 3; o++, P *= 2, a *= 0.5) g += a * perlin(u, v, w, P, 201 + o);
    ch[3][n] = g;
    if (x === N - 1 && y === N - 1) yield;
  }
  const data = new Uint8Array(N ** 3 * 4);
  for (let c = 0; c < 4; c++) {
    let lo = Infinity, hi = -Infinity; const a = ch[c];
    for (let i = 0; i < a.length; i++) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; }
    if (c === 0) lo = 0;
    const k = 255 / (hi - lo || 1);
    // noise texel slots (written here once, read by the cloud march and the puffs; all 0..1 after normalising):
    //   .r: caps, hemispherical cap height sqrt(1 - F1²/R²) round Worley points (R 0.62 cell), 4 cells/tile, read by lobesNode and the cotton lobes
    //   .g: perlinworley, Perlin-Worley shape noise, read by erosion (worley knob), the high layer, the tower warp and the cotton lumps
    //   .b: worley, Worley fbm detail (8/16/32 cells), read by erosion
    //   .a: fbm, gradient-noise fbm (8/16/32 per tile), read by the billows, the high layer, the tower warp, the rain streaks and the cotton strands
    for (let i = 0; i < a.length; i++) data[i * 4 + c] = Math.round((a[i] - lo) * k);
  }
  const tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1; tex.needsUpdate = true;
  const out = { tex, ms: performance.now() - t0 };
  noiseCache.set(THREE, out);
  return out;
}

// Fixed rotations for the lobe octaves (rows of 3×3), so octaves never line up.
function octaveRotations(THREE, n) {
  const rows = [];
  for (let o = 0; o < n; o++) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.61 * (o + 1), 1.37 * (o + 1), 0.29 * (o + 1)));
    const e = m.elements;
    rows.push([[e[0], e[4], e[8]], [e[1], e[5], e[9]], [e[2], e[6], e[10]]]);
  }
  return rows;
}

// Cauliflower lobes: hemispherical caps sqrt(1 - F1²/R²) around Worley points over rotated
// octaves, each octave half the size, faded out below the pixel footprint (after freeborn, MIT).
// Returns a displacement in metres (positive = outward). p: vec3 metres, size: largest lobe
// cell (m), fp: footprint (m), rise: vec3 offset per metre of lobe size (boil), octaves: JS int,
// from: first octave (so a caller can evaluate the big lobes first and the rest only when near).
export function lobesNode(TSL, THREE, noiseTex, p, size, fp, rise, octaves, from = 0) {
  const { vec3, float, dot, texture3D, saturate } = TSL;
  const R = octaveRotations(THREE, octaves);
  let disp = float(0);
  for (let o = from; o < octaves; o++) {
    const s = size.mul(Math.pow(0.5, o));
    const q = p.sub(rise.mul(s).mul(1 + 0.35 * o)).div(s.mul(4));      // 4 lobe cells per tile
    const r = R[o];
    const qr = vec3(dot(vec3(...r[0]), q), dot(vec3(...r[1]), q), dot(vec3(...r[2]), q)).add(0.173 * o);
    const cap = texture3D(noiseTex, qr, float(0)).r;
    const w = saturate(s.div(fp.mul(2.0)).sub(0.5));
    disp = disp.add(cap.mul(s).mul(w));
  }
  return disp;
}

// GPU time of `run` (n repeats): timestamp queries when the renderer was created with
// trackTimestamp: true and the device has 'timestamp-query'; otherwise wall time to queue idle.
export async function gpuTime(renderer, run, n) {
  const b = renderer.backend || {};
  let ts = false; try { ts = !!b.trackTimestamp && renderer.hasFeature('timestamp-query'); } catch {}
  if (ts) {
    await renderer.resolveTimestampsAsync('render');
    for (let i = 0; i < n; i++) run(i);
    const d = await renderer.resolveTimestampsAsync('render');
    return { ms: d / n, how: 'gpu-timestamps' };
  }
  run(0); if (b.device) await b.device.queue.onSubmittedWorkDone();
  const t0 = performance.now();
  for (let i = 0; i < n; i++) run(i);
  if (b.device) await b.device.queue.onSubmittedWorkDone();
  return { ms: (performance.now() - t0) / n, how: 'wall-clock' };
}

// ---------------------------------------------------------------- the volume
/* the drift waits for the page's first settle (settled.js loadQuiet; pages without the tracker drift at once; fix3-integrate: the load's own cap is the bound, the 150 s timer is gone), so every load meets the same clouds over the sun at the same moment after it opens */
const settledOnce = (() => { let ok = false; return () => ok || (ok = !reportsLoad() || settleReady('clouds-drift', () => loadQuiet())); })();
export function createVolumeClouds({ THREE, TSL, shared = {}, scale = 0.5, steps = 40 } = {}) {
  const {
    Fn, uniform, float, int, vec2, vec3, vec4, Loop, If, Break, select, texture, texture3D, screenUV,
    mix, clamp, saturate, smoothstep, max, min, abs, exp, sqrt, pow, dot, length, normalize, fract, floor, sin,
    textureLoad, ivec2, positionGeometry, cameraPosition, cameraProjectionMatrix, cameraProjectionMatrixInverse, cameraViewMatrix, cameraWorldMatrix,
  } = TSL;

  const noise = createCloudNoise(THREE);
  const NT = noise.tex;
  const asU = (v, d) => (v && v.isNode) ? v : uniform(v ?? d);
  const S = {
    cuLit: asU(shared.cuLit, new THREE.Color(1.0, 0.96, 0.9)),
    cuShade: asU(shared.cuShade, new THREE.Color(0.45, 0.55, 0.7)),
    cuGlow: asU(shared.cuGlow, new THREE.Color(1.0, 0.7, 0.45)),
    fog: asU(shared.fog, new THREE.Color(0.7, 0.78, 0.88)),
    sunDir: asU(shared.sunDir, new THREE.Vector3(0.3, 0.6, -0.7).normalize()),
    under: asU(shared.under, new THREE.Color(0.35, 0.33, 0.3)),
  };
  const sunShared = !!shared.sunDir;   /* the rig's cloud shadow faded with shared.sunDir.y, or not at all (1) when there was none */

  // ---- knobs (vol.set writes these)
  const U = {
    base: uniform(1500), top: uniform(4200), tile: uniform(2600),
    // coverR.x/.y/.z/.w: coverr, horizontal distances from the camera where cover[] applies, m, increasing; written by vol.set (fit.coverR), read by coverAt
    // cover.x/.y/.z/.w:  cover, fraction of sky that is cloud at coverR.x/.y/.z/.w, 0..1 (linear between); vol.set (fit.cover), read by coverAt
    coverR: uniform(new THREE.Vector4(3000, 12000, 30000, 70000)), cover: uniform(new THREE.Vector4(0.45, 0.45, 0.45, 0.4)),
    sigma: uniform(0.035), lobes: uniform(0.9), lobeSize: uniform(320), fine: uniform(0.5), erode: uniform(0.35),
    dark: uniform(0.5), worley: uniform(0.5), stretch: uniform(0), rows: uniform(0), flat: uniform(0), reach: uniform(0.85),
    anvil: uniform(0), glow: uniform(1), soft: uniform(70), merge: uniform(0.22), litGain: uniform(1), shadeGain: uniform(1),
    warmth: uniform(0.5), haze: uniform(60000), maxDist: uniform(90000), rain: uniform(0),
    // high thin layer (fit.layer1), written by vol.set, read by the march's layer-1 block:
    //   l1a.x: base, layer bottom altitude, m, 3000..12000    l1a.y: top, layer top altitude, m, > base
    //   l1a.z: cover, how much of the high sky is cloud, 0..1  l1a.w: sigma, extinction at density 1, 1/m, ~0.0025 x fit sigma
    //   l1b.x: stretch, streaking along the wind, 0..1          l1b.y: rows, ripples across the wind, 0..1
    //   l1b.z: tile, feature size, m, 1000..10000                l1b.w: on, layer enabled, 0 | 1
    l1a: uniform(new THREE.Vector4(8500, 9300, 0, 0.0025)),
    l1b: uniform(new THREE.Vector4(0, 0, 5000, 0)),
    on0: uniform(1),
  };
  // ---- per-frame
  // camPos.xyz: P of the camera, world m. jitter.xy: sub-pixel offset this frame, 0..1 px (R2 sequence).
  // flow.xyz: flow, accumulated wind advection, m (x, 0, z). res.xy / mres.xy: cloud buffer / march buffer size, px.
  // phase.xy: which pixel of each 2×2 block is marched this frame, 0 | 1. shCentre.xy: shadow-map centre, world x/z m.
  // All written by vol.render each frame, read by the march, resolve and shadow passes.
  const F = {
    camPos: uniform(new THREE.Vector3()), invProj: uniform(new THREE.Matrix4()), camWorld: uniform(new THREE.Matrix4()),
    prevVP: uniform(new THREE.Matrix4()), jitter: uniform(new THREE.Vector2()), frame: uniform(0), pixAngle: uniform(0.001),
    flow: uniform(new THREE.Vector3()),     // wind advection (m), integrated on the CPU so motion changes never jump
    boilT: uniform(0), blend: uniform(1), res: uniform(new THREE.Vector2(1, 1)), mres: uniform(new THREE.Vector2(1, 1)),
    phase: uniform(new THREE.Vector2()), hasHist: uniform(0), steps: uniform(steps * 2, 'int'),
    shCentre: uniform(new THREE.Vector2()), shExtent: uniform(40000), useOcc: uniform(0),
  };

  // ---- helpers
  const fall = (a, b, x) => smoothstep(a, b, x).oneMinus();     // 1 below a, 0 above b (edges never reversed)
  const altitude = p => p.y.add(p.x.mul(p.x).add(p.z.mul(p.z)).mul(INV_2R));
  const hash42 = Fn(([p]) => {            // hash without sine (Dave Hoskins, MIT)
    const p4 = fract(vec4(p.x, p.y, p.x, p.y).mul(vec4(0.1031, 0.1030, 0.0973, 0.1099))).toVar();
    p4.addAssign(dot(p4, p4.wzxy.add(33.33)));
    return fract(p4.xxyz.add(p4.yzzw).mul(p4.zywx));
  });
  const smin = (a, b, k) => {
    const h = max(k.sub(abs(a.sub(b))), 0).div(k);
    return min(a, b).sub(h.mul(h).mul(k).mul(0.25));
  };
  // paraboloid h(o + t d) = H: returns vec2(near, far), far < near when missed
  const hitAlt = Fn(([o, d, H]) => {
    const a = d.x.mul(d.x).add(d.z.mul(d.z)).mul(INV_2R).add(1e-12);
    const b = d.y.add(o.x.mul(d.x).add(o.z.mul(d.z)).mul(2 * INV_2R));
    const c = altitude(o).sub(H);
    const disc = b.mul(b).sub(a.mul(c).mul(4));
    const s = sqrt(max(disc, 0));
    const q = b.add(select(b.greaterThanEqual(0), s, s.negate())).mul(-0.5);
    const r1 = q.div(a), r2 = c.div(select(abs(q).lessThan(1e-9), 1e-9, q));
    // .x: near distance along the ray to altitude H, m; .y: far distance, m; y < x means the ray misses
    return select(disc.lessThan(0), vec2(1, -1), vec2(min(r1, r2), max(r1, r2)));
  });
  const coverAt = d => {
    const r = U.coverR, c = U.cover;
    const a = mix(c.x, c.y, saturate(d.sub(r.x).div(r.y.sub(r.x))));
    const b = mix(a, c.z, saturate(d.sub(r.y).div(r.z.sub(r.y))));
    return mix(b, c.w, saturate(d.sub(r.z).div(r.w.sub(r.z))));
  };

  // ---- the tower field (2D cells, 2×2 nearest) -> signed distance (m) at altitude y above base.
  //      Cheap (4 hashes + 1 warp fetch): the march evaluates only this in clear air.
  const towers = Fn(([pw, y, cov]) => {
    const thick = U.top.sub(U.base);
    const st = U.stretch.mul(3).add(1);
    const q = vec2(pw.x.div(st), pw.z).div(U.tile).toVar();
    const wv = texture3D(NT, vec3(q.mul(0.29), 0.43), float(0));
    const qw = q.add(vec2(wv.g, wv.a).sub(0.5).mul(0.55));          // warp: no two silhouettes alike
    // mackerel rows: coverage rides on stripes across the wind
    const rowWave = sin(q.y.mul(6.2832 * 0.9).add(sin(q.x.mul(1.7)).mul(0.6))).mul(0.5).add(0.5);
    const covR = cov.mul(mix(float(1), rowWave.mul(1.6), U.rows));
    const c0 = floor(q.sub(0.5));
    const sdf = float(1e6).toVar();
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const c = c0.add(vec2(i, j));
      const hh = hash42(c);   // cell hash: .xy jitter of the tower centre 0..1, .z exist threshold (cover rank) 0..1, .w size rank (radius, height) 0..1
      const ctr = c.add(0.5).add(hh.xy.sub(0.5).mul(0.5));
      const exist = smoothstep(hh.z.mul(0.85), hh.z.mul(0.85).add(0.2), covR);
      const Rm = U.tile.mul(mix(0.3, 0.52, hh.w)).mul(mix(float(1), float(1.7), U.flat)).mul(mix(0.55, 1, exist));
      const H = max(thick.sub(U.lobeSize.mul(U.lobes).mul(1.1)), thick.mul(0.5)).mul(mix(0.42, 1.0, fract(hh.w.mul(7.13).add(hh.x)))).mul(U.reach)
        .mul(mix(float(1), float(0.3), U.flat)).mul(mix(0.35, 1, exist));
      const yn = y.div(max(H, 1));
      const Rr = Rm.mul(U.anvil.mul(smoothstep(0.55, 1.0, yn)).mul(1.6).add(1)).mul(mix(float(1), float(0.6), pow(saturate(yn), 1.5).mul(saturate(H.div(Rm).mul(0.5).sub(0.3)))));   // tall towers taper
      const dh = length(qw.sub(ctr)).mul(U.tile);
      // ellipsoid centred above the base: sides bulge out over a narrower flat base
      const e = length(vec2(dh.div(Rr), y.sub(H.mul(0.34)).div(H.mul(0.66)))).sub(1);   // dome tops out at H
      const d = select(exist.greaterThan(0.002), e.mul(min(Rr, H.mul(0.7))), float(1e6));
      sdf.assign(smin(sdf, d, U.merge.mul(U.tile)));
    }
    return sdf;
  });

  const baseCalm = hn => smoothstep(0.0, 0.12, hn).mul(0.75).add(0.25);   // flatter, calmer bases
  // ---- detail on top of the tower distance: returns vec2(sdf m, density 0..1). lobeOcts and
  //      detail are JS constants, so the march and the light taps compile as lighter variants.
  const makeDetail = (lobeOcts, detail, from = 0) => Fn(([pw, y, sdT, fp]) => {
    const thick = U.top.sub(U.base);
    const sdf = sdT.toVar();
    const hn = saturate(y.div(thick));
    const wTop = baseCalm(hn);
    const rise = vec3(0, F.boilT, 0);
    const fine = () => {
      if (lobeOcts > from) sdf.subAssign(lobesNode(TSL, THREE, NT, pw, U.lobeSize, fp, rise, lobeOcts, from).mul(U.lobes).mul(wTop));
      if (detail) {
        const sF = U.lobeSize.mul(Math.pow(0.5, lobeOcts));
        const n = texture3D(NT, pw.sub(rise.mul(sF).mul(2.5)).div(sF.mul(3)), float(0)).a;
        const lod = saturate(sF.div(fp.mul(2)).sub(0.5));
        sdf.subAssign(abs(n.mul(2).sub(1)).oneMinus().mul(U.fine).mul(sF).mul(wTop).mul(lod));   // billows
      }
    };
    // footprint LOD: past this distance every finer octave has faded to zero, so skip their fetches
    if (from >= 2) If(fp.lessThan(U.lobeSize.mul(Math.pow(0.5, from))), fine); else fine();
    const dens = saturate(sdf.negate().div(U.soft)).toVar();
    if (detail) {                                               // erosion only across the soft edge
      const dt = texture3D(NT, pw.sub(vec3(0, F.boilT, 0).mul(U.lobeSize)).div(U.lobeSize.mul(9)), float(0));
      const de = mix(dt.g, dt.b, U.worley).mul(U.erode).mul(dens.oneMinus().mul(0.85).add(0.15));
      dens.assign(saturate(dens.sub(de).div(max(de.oneMinus(), 0.05))));
    }
    const baseFade = mix(float(40), float(220), U.flat);
    const rim = U.soft.mul(3).add(120).mul(saturate(sdf.div(U.soft.mul(-6).sub(200))).oneMinus());   // the flat base curls up at its rim
    dens.mulAssign(smoothstep(0, baseFade, y.sub(rim.mul(U.flat.oneMinus()))).mul(fall(thick.mul(0.8), thick, y)));
    return vec2(sdf, dens);   // .x: sdf, signed distance to the cloud surface, m (< 0 inside); .y: density, 0..1 (x sigma = extinction)
  });
  const detailMain = makeDetail(4, true, 2);           // octaves 0-1 are applied by the march itself
  const detailLight = makeDetail(2, false);
  const margin = () => U.lobeSize.mul(U.lobes).mul(1.2).add(U.soft).add(U.lobeSize.mul(U.fine).mul(0.07));
  // light-tap density: towers first, lobes only near a surface
  const makeLightTap = lobes => Fn(([p, fp]) => {
    const y = altitude(p).sub(U.base);
    const pw = p.add(F.flow);
    const sdT = towers(pw, y, coverAt(length(p.xz.sub(F.camPos.xz))));
    const out = float(0).toVar();
    If(sdT.lessThan(margin()), () => {
      if (lobes) out.assign(detailLight(pw, y, sdT, fp).y);
      else {
        const thick = U.top.sub(U.base);
        out.assign(saturate(sdT.add(U.lobeSize.mul(U.lobes).mul(0.6)).negate().div(U.soft.add(fp)))
          .mul(smoothstep(0, 40, y)).mul(fall(thick.mul(0.9), thick, y)));
      }
    });
    return out;
  });
  const tapLight = makeLightTap(true), tapCheap = makeLightTap(false);

  // ---- phase: normalised so isotropic = 1
  const hg = (g, c) => float(1 - g * g).div(pow(float(1 + g * g).sub(c.mul(2 * g)), 1.5));

  // ---- ray from the pass's screen uv
  const rayDir = uvN => {
    const ndc = vec2(uvN.x.mul(2).sub(1), uvN.y.mul(-2).add(1));
    const v = F.invProj.mul(vec4(ndc, 0.5, 1));
    return normalize(F.camWorld.mul(vec4(v.xyz.div(v.w), 0)).xyz);
  };

  // ---- optional occluder depth (solid objects on vol.occluderLayer), at cloud resolution
  const occRT = new THREE.RenderTarget(4, 4);
  occRT.depthTexture = depthTexture(THREE, 4, 4);   // depth: perspective depth of the nearest occluder, 0..1 (1 = none), written by the occluder pass, read by the march
  const occMat = new THREE.MeshBasicNodeMaterial(); occMat.colorWrite = false;
  const occCam = new THREE.PerspectiveCamera();

  // ---- the march: one pixel of each 2×2 block per frame (the phase cycles), the resolve
  //      fills the other three from reprojected history
  const marchNode = Fn(() => {
    const px = floor(screenUV.mul(F.mres)).mul(2).add(F.phase).toVar();      // full-res pixel this texel serves
    const uvJ = px.add(F.jitter).div(F.res);
    const o = F.camPos;
    const d = rayDir(uvJ).toVar();
    const sun = normalize(S.sunDir);
    const camH = altitude(o);
    const tb = hitAlt(o, d, U.base), tt = hitAlt(o, d, U.top);
    // segment inside the shell (first interval)
    const below = camH.lessThan(U.base), above = camH.greaterThan(U.top);
    const baseAhead = tb.y.greaterThanEqual(tb.x).and(tb.x.greaterThan(0));
    const t0 = select(below, tb.y, select(above, tt.x, float(0))).toVar();
    const t1 = select(below, tt.y, select(baseAhead, min(tt.y, tb.x), tt.y)).toVar();
    t1.assign(select(above.and(tt.y.lessThan(tt.x)), float(-1), select(above.and(baseAhead), tb.x, t1)));
    t0.assign(max(t0, 0)); t1.assign(min(t1, U.maxDist));
    const tg = hitAlt(o, d, float(0));                                  // the ground ends every ray
    const tLim = select(tg.y.greaterThanEqual(tg.x).and(tg.x.greaterThan(0)), tg.x, float(1e9)).toVar();
    If(F.useOcc.greaterThan(0.5), () => {                               // and so do solid objects (occluder depth)
      const dz = textureLoad(occRT.depthTexture, ivec2(px)).x;
      const vp = F.invProj.mul(vec4(px.add(0.5).div(F.res).mul(vec2(2, -2)).add(vec2(-1, 1)), dz, 1));
      tLim.assign(select(notSkyDepth(TSL, dz), min(tLim, length(vp.xyz.div(vp.w))), tLim));
    });
    t1.assign(min(t1, tLim));
    t1.assign(select(U.on0.greaterThan(0.5), t1, t0));

    const ign = fract(float(52.9829189).mul(fract(dot(px.add(F.frame.mul(5.588238)), vec2(0.06711056, 0.00583715))))).toVar();
    const cosT = dot(d, sun);
    const ph = [0, 1, 2].map(i => {                       // MS octaves flatten the phase (Athenaion / Wrenninge)
      const k = Math.pow(0.5, i);
      return mix(hg(0.3 * k, cosT), hg(0.82 * k, cosT), U.glow.mul(0.22)).add(hg(-0.25 * k, cosT).mul(0.12));
    });
    const lowSun = pow(saturate(float(1).sub(sun.y.mul(2.2))), 2);
    const sunCol = S.cuLit.mul(U.litGain).toVar();
    const gild = S.cuGlow.mul(U.warmth.mul(lowSun).mul(2)).add(S.cuGlow.mul(U.glow.mul(pow(saturate(cosT), 6)).mul(0.6))).toVar();
    const thick = U.top.sub(U.base);
    const mg = margin().toVar();

    const T = float(1).toVar(), L = vec3(0).toVar(), wD = float(0).toVar(), wS = float(0).toVar();
    const t = t0.add(ign.mul(40)).toVar();
    // THE BUDGET: in the layer (or within `near` m of it) every pixel marches from the eye: fewer light taps, a smaller fetch cap, an earlier stop, steps that grow as the cap is spent
    const B = CLOUD_BUDGET, inL = select(camH.greaterThan(U.base.sub(B.near)).and(camH.lessThan(U.top.add(B.near))), float(1), float(0)).toVar();
    const cap = mix(float(B.samples), float(B.samplesIn), inL).toVar(), stopT = mix(float(B.stopT), float(B.stopTIn), inL).toVar();
    const nCheap = select(inL.greaterThan(0.5), int(B.cheapIn), int(B.cheap)).toVar(), spent = float(0).toVar();
    If(t1.greaterThan(t0), () => {
      Loop({ start: int(0), end: loopEnd(F.steps, B.stepsMax), type: 'int', condition: '<' }, () => {
        If(t.greaterThan(t1).or(T.lessThan(stopT)).or(spent.greaterThan(cap)), () => { Break(); });
        const p = o.add(d.mul(t)).toVar();
        const fp = t.mul(F.pixAngle).add(1);
        const y = altitude(p).sub(U.base).toVar();
        const pw = p.add(F.flow).toVar();
        const sdT = towers(pw, y, coverAt(length(p.xz.sub(F.camPos.xz)))).toVar();
        const stepIn = clamp(fp.mul(3).add(U.soft.mul(0.5)), 28, 480).mul(mix(1, 0.7, ign)).mul(spent.div(cap).mul(inL).mul(B.grow).add(1)).toVar();
        If(sdT.greaterThan(mg), () => {
          // clear air far from any tower: skip by the distance bound, never touching the noise
          spent.addAssign(B.cost.clear);
          t.addAssign(clamp(sdT.sub(mg).mul(0.9), stepIn, U.tile.mul(0.3)).mul(mix(1, 0.8, ign)));
        }).Else(() => {
         // nearer: the two big lobe octaves tighten the bound before the fine detail is paid for
         const sd2 = sdT.sub(lobesNode(TSL, THREE, NT, pw, U.lobeSize, fp, vec3(0, F.boilT, 0), 2).mul(U.lobes).mul(baseCalm(saturate(y.div(thick))))).toVar();
         const mg2 = U.lobeSize.mul(U.lobes).mul(0.3).add(U.soft).add(U.lobeSize.mul(U.fine).mul(0.07));
         If(sd2.greaterThan(mg2), () => {
          spent.addAssign(B.cost.near);
          t.addAssign(max(sd2.sub(mg2).mul(0.85), stepIn));
         }).Else(() => {
          const f = detailMain(pw, y, sd2, fp).toVar();
          If(f.y.greaterThan(0.003), () => {
            spent.addAssign(nCheap.toFloat().add(B.cost.lit));
            // light march, doubling steps: 1 tap with lobes, then the coarse taps (5, reach ~2.2 km, so big clouds model; 2 in the layer)
            const tau = float(0).toVar(), dl = max(U.soft.mul(0.5), 35).toVar(), sl = float(0).toVar();
            Loop(1, () => {
              tau.addAssign(tapLight(p.add(sun.mul(sl.add(dl.mul(0.5)))), max(dl, fp)).mul(dl));
              sl.addAssign(dl); dl.mulAssign(2);
            });
            Loop(B.cheap, ({ i }) => {
              If(i.greaterThanEqual(nCheap), () => { Break(); });
              tau.addAssign(tapCheap(p.add(sun.mul(sl.add(dl.mul(0.5)))), max(dl, fp)).mul(dl));
              sl.addAssign(dl); dl.mulAssign(2);
            });
            tau.mulAssign(U.sigma);
            const hn = saturate(y.div(thick));
            // upward sky occlusion from the distance bound: how deep under the surface we are
            const skyOcc = exp(max(f.x.negate(), 0).mul(U.sigma).mul(-0.03)).mul(hn.mul(0.5).add(0.5));
            let ms = float(0);
            [0.62, 0.26, 0.1].forEach((a, i) => { ms = ms.add(exp(tau.mul(-Math.pow(0.4, i))).mul(ph[i]).mul(a)); });
            ms = ms.add(exp(tau.mul(-0.05)).mul(0.1));               // deep diffuse transmission: light-filled bases
            const sigE = f.y.mul(U.sigma).toVar();
            const powder = mix(float(1), float(1).sub(exp(sigE.mul(-160))).mul(0.6).add(0.4), saturate(cosT.negate().mul(0.5).add(0.5)));
            const direct = sunCol.add(gild.mul(exp(tau.mul(-1.2)))).mul(ms).mul(powder);   // gilding stays on the sunlit skin
            const ambTop = S.cuShade.mul(skyOcc.mul(0.8).add(0.2)).mul(hn.mul(0.5).add(0.6));
            const ambBot = S.under.mul(hn.oneMinus().mul(0.6));
            const amb = ambTop.add(ambBot).mul(U.shadeGain).mul(mix(float(1), smoothstep(-0.05, 0.45, hn).mul(0.65).add(0.35), U.dark));
            const Ls = direct.add(amb);
            const Tst = exp(sigE.mul(stepIn).negate());
            const w = T.mul(Tst.oneMinus());
            L.addAssign(Ls.mul(w));                                  // energy-conserving (Hillaire), albedo 1
            wD.addAssign(w.mul(t)); wS.addAssign(w);
            T.mulAssign(Tst);
            t.addAssign(stepIn);
          }).Else(() => { spent.addAssign(B.cost.thin); t.addAssign(max(f.x.mul(0.8), stepIn)); });
         });
        });
      });
    });

    // aerial perspective + far thinning
    const dMean = select(wS.greaterThan(1e-5), wD.div(max(wS, 1e-5)), t1);
    const done = T.lessThan(0.04);
    L.assign(select(done, L.div(max(T.oneMinus(), 1e-4)), L));
    const alpha = select(done, float(1), T.oneMinus()).toVar();
    const thin = fall(U.maxDist.mul(0.6), U.maxDist, dMean);
    L.mulAssign(thin); alpha.mulAssign(thin);
    const fogK = exp(dMean.div(U.haze).negate()).oneMinus();
    L.assign(mix(L, S.fog.mul(alpha), fogK));
    const Tt = alpha.oneMinus().toVar();

    // thin high layer (cirrus / altocumulus), behind the main layer
    If(U.l1b.w.greaterThan(0.5), () => {
      const mid = U.l1a.x.add(U.l1a.y).mul(0.5);
      const th = hitAlt(o, d, mid);
      const t2 = select(camH.lessThan(mid), th.y, th.x);
      If(th.y.greaterThanEqual(th.x).and(t2.greaterThan(0)).and(t2.lessThan(min(U.maxDist.mul(2.5), tLim))), () => {
        const p2 = o.add(d.mul(t2)).add(F.flow.mul(1.8));
        const st = U.l1b.x.mul(5).add(1);
        const q = vec3(p2.x.div(st), p2.z, 0).div(U.l1b.z);
        const n1 = texture3D(NT, vec3(q.x, q.y, 0.31), float(0)).g;
        const n2 = texture3D(NT, vec3(q.x.mul(3.1), q.y.mul(3.1), 0.67), float(0)).a;
        const rw = sin(q.y.mul(6.2832 * 2.5).add(n1.mul(3))).mul(0.5).add(0.5);
        const n = mix(n1.mul(0.7).add(n2.mul(0.3)), n1.mul(0.4).add(rw.mul(0.6)).mul(n2.mul(0.6).add(0.6)), U.l1b.y);
        const dd = saturate(n.sub(U.l1a.z.oneMinus()).div(max(U.l1a.z.mul(0.7), 0.05)));
        const cosZ = abs(d.y.add(dot(p2.xz, d.xz).mul(2 * INV_2R)));
        const path = U.l1a.y.sub(U.l1a.x).div(max(cosZ, 0.06));
        const a2 = exp(dd.mul(U.l1a.w).mul(path).negate()).oneMinus().mul(fall(U.maxDist, U.maxDist.mul(2.5), t2)).toVar();
        const c2 = sunCol.add(gild).mul(ph[0].mul(0.8).add(0.35)).add(S.cuShade.mul(0.7).mul(U.shadeGain));
        const c2f = mix(c2, S.fog, exp(t2.div(U.haze.mul(1.6)).negate()).oneMinus());
        L.addAssign(Tt.mul(c2f).mul(a2)); Tt.mulAssign(a2.oneMinus());
      });
    });

    // rain shafts below dense towers (6 taps in the band under the base)
    If(U.rain.greaterThan(0.01).and(camH.lessThan(U.base)), () => {
      const tr = tb.y;                                  // where the ray leaves the base: shafts lie before it
      const rT = float(1).toVar(), rL = vec3(0).toVar();
      const tEnd = min(min(min(tr, U.maxDist.mul(0.6)), 40000), tLim);
      Loop(6, ({ i }) => {
        const tt2 = tEnd.mul(float(i).add(ign).add(0.5).div(6));
        const pr = o.add(d.mul(tt2));
        const hr = altitude(pr);
        const pw = pr.add(F.flow);
        const col = fall(-900, -350, towers(pw, float(300), coverAt(length(pr.xz.sub(F.camPos.xz)))));   // only under deep cores
        const streak = texture3D(NT, vec3(pw.x.div(2600), hr.div(9000).add(F.boilT.mul(0.3)), pw.z.div(2600)), float(0)).g;
        const rd = col.mul(smoothstep(0.35, 0.75, streak)).mul(fall(U.base.mul(0.7), U.base, hr)).mul(smoothstep(0, 60, hr)).mul(U.rain);   // above ground only
        const a3 = exp(rd.mul(tEnd.div(6)).mul(-0.00025)).oneMinus();
        rL.addAssign(rT.mul(a3).mul(mix(S.under, S.fog, 0.5)).mul(U.shadeGain));
        rT.mulAssign(a3.oneMinus());
      });
      L.assign(rL.add(L.mul(rT))); Tt.mulAssign(rT);
    });
    // march output (curRT, then outRT / histRT / vol.texture): .rgb Cd, premultiplied scattered radiance, linear (0..~3);
    // .a Alpha, cloud coverage 1 - transmittance, 0..1. Composite: sky * (1 - a) + rgb. Read by resolve, the overlay and the host sky.
    return vec4(L, Tt.oneMinus());
  });

  // ---- resolve: history reprojected by view direction, running average while still
  const curRT = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const outRT = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const histRT = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  for (const rt of [curRT, outRT, histRT]) rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  const resolveNode = Fn(() => {
    const P = floor(screenUV.mul(F.res));
    const mine = P.sub(floor(P.mul(0.5)).mul(2)).sub(F.phase);
    const isMine = abs(mine.x).add(abs(mine.y)).lessThan(0.5);
    const cur = texture(curRT.texture, floor(P.mul(0.5)).add(0.5).div(F.mres), float(0));
    const up = texture(curRT.texture, screenUV, float(0));                 // spatial fallback
    const d = rayDir(screenUV);
    const clip = F.prevVP.mul(vec4(d, 1));
    const ndc = clip.xy.div(clip.w);
    const puv = vec2(ndc.x.mul(0.5).add(0.5), ndc.y.mul(-0.5).add(0.5));
    const ok = clip.w.greaterThan(0).and(puv.x.greaterThan(0)).and(puv.x.lessThan(1)).and(puv.y.greaterThan(0)).and(puv.y.lessThan(1));
    const hist = texture(histRT.texture, puv, float(0));
    const okH = ok.and(F.hasHist.greaterThan(0.5));
    return select(isMine, mix(hist, cur, select(okH, F.blend, float(1))), select(okH, hist, up));
  });
  const copyNode = Fn(() => texture(outRT.texture, screenUV, float(0)));

  // ---- cloud shadow map (ZyFou): 3 taps across the slab along the sun ray
  const shadowRT = new THREE.RenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: false });
  shadowRT.texture.minFilter = shadowRT.texture.magFilter = THREE.LinearFilter;
  const shadowNode = Fn(() => {
    const sun = normalize(S.sunDir);
    const g = vec3(screenUV.x.sub(0.5).mul(F.shExtent).add(F.shCentre.x), 0, screenUV.y.sub(0.5).mul(F.shExtent).add(F.shCentre.y));
    const tau = float(0).toVar();
    const thick = U.top.sub(U.base);
    const sy = max(sun.y, 0.05);
    for (const k of [0.2, 0.45, 0.75]) {
      const hgt = U.base.add(thick.mul(k));
      const p = g.add(sun.mul(hgt.div(sy)));
      tau.addAssign(tapCheap(p, float(400)));
    }
    const tr = exp(tau.mul(thick.div(3)).mul(U.sigma).mul(-0.25));
    // shadow map texel: .r sunvis, sun transmittance through the clouds at the ground, 0..1 (read by vol.shadowAt); .g .b unused 0; .a 1
    return vec4(mix(float(1), tr, smoothstep(0.02, 0.2, sun.y).mul(U.on0)), 0, 0, 1);
  });

  // ---- overlay: composites the clouds over the scene from inside it (draw it after opaque, before
  //      transparent). Each pixel is depth-tested where its ray enters the cloud layer, so solid
  //      objects nearer than the clouds stay in front at full resolution, with no half-res halo.
  const ovMat = new THREE.NodeMaterial();
  ovMat.vertexNode = vec4(positionGeometry.xy, 0, 1);
  ovMat.fragmentNode = Fn(() => texture(outRT.texture, screenUV))();
  ovMat.depthNode = Fn(() => {
    const v = cameraProjectionMatrixInverse.mul(vec4(screenUV.x.mul(2).sub(1), screenUV.y.mul(-2).add(1), 0.5, 1));
    const d = normalize(cameraWorldMatrix.mul(vec4(v.xyz.div(v.w), 0)).xyz);
    const o = cameraPosition, h = altitude(o);
    const tb = hitAlt(o, d, U.base), tt = hitAlt(o, d, U.top);
    const t0 = select(h.lessThan(U.base), tb.y, select(h.greaterThan(U.top), tt.x, float(0)));
    const c = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(o.add(d.mul(max(t0, 1))), 1));
    return clamp(c.z.div(c.w), 0, 1);
  })();
  ovMat.transparent = true; ovMat.depthTest = true; ovMat.depthWrite = false;
  ovMat.blending = THREE.CustomBlending;
  ovMat.blendSrc = THREE.OneFactor; ovMat.blendDst = THREE.OneMinusSrcAlphaFactor;
  ovMat.blendSrcAlpha = THREE.ZeroFactor; ovMat.blendDstAlpha = THREE.OneFactor;
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ovMat);
  overlay.frustumCulled = false; overlay.renderOrder = 5; overlay.name = 'clouds:overlay';

  const mk = node => { const m = new THREE.NodeMaterial(); m.fragmentNode = node(); m.depthTest = m.depthWrite = false; return new THREE.QuadMesh(m); };
  const qMarch = mk(marchNode), qResolve = mk(resolveNode), qCopy = mk(copyNode), qShadow = mk(shadowNode);
  qMarch.name = 'clouds-march'; qResolve.name = 'clouds-resolve'; qCopy.name = 'clouds-copy'; qShadow.name = 'clouds-shadow';   /* named in the stall guard's pass list (?stallguard=all) */

  // ---- state
  let occDrawn = false, shadowDue = false, enabled = true, sc = scale, n = 0, nr = 0, frame = 0, last = performance.now(), frozen = null, motion = 1, boil = 1;
  /*
 * THE PHASE COMES FROM THE MARCH COUNT, NOT THE FRAME. The idle throttle skips odd frames, so a phase from the frame
 * ran only [0,0] and [1,0]: the pixels in every second row were never marched again once a still view had converged and kept their history for good (the row streaks; black rows where that history
 * was dark). And the history follows the light: a jump in the sun, sky or fog colours cuts the running mean, so an old lighting never stays in the sky.
 */
  let marches = 0; const LIGHT_KEYS = ['cuLit', 'cuShade', 'cuGlow', 'fog', 'under', 'sunDir'], lightWas = new Float32Array(LIGHT_KEYS.length * 3).fill(NaN);
  function lightJump() { let j = 0, k = 0; for (const key of LIGHT_KEYS) { const v = S[key]?.value; if (!v) { k += 3; continue; } const a = v.isColor ? [v.r, v.g, v.b] : [v.x, v.y, v.z]; for (const x of a) { const d = Number.isNaN(lightWas[k]) ? 1 : Math.abs(x - lightWas[k]) / Math.max(0.05, Math.abs(lightWas[k])); if (d > j) j = d; lightWas[k++] = x; } } return j; }
  let windV = new THREE.Vector2(6, 2), fl = new THREE.Vector3(), bt = 0, clock = 0;
  const prevQ = new THREE.Quaternion(), prevPos = new THREE.Vector3(), prevProj = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), size = new THREE.Vector2();
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) motion = 0.04; } catch {}

  function ensureSize(renderer, s = sc) {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(4, Math.round(size.x * s)), h = Math.max(4, Math.round(size.y * s));
    if (outRT.width !== w || outRT.height !== h) {
      for (const rt of [outRT, histRT]) rt.setSize(w, h);
      curRT.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); occRT.setSize(w, h); occDrawn = false; n = 0; nr = 0;
    }
    F.res.value.set(w, h); F.mres.value.set(curRT.width, curRT.height);
  }
  function camUniforms(camera, adv) {
    camera.updateMatrixWorld();
    F.camPos.value.setFromMatrixPosition(camera.matrixWorld);
    F.invProj.value.copy(camera.projectionMatrixInverse);
    F.camWorld.value.copy(camera.matrixWorld);
    F.pixAngle.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov || 50) / 2) / F.res.value.y;
    // reprojection by view direction: previous projection × previous rotation (no translation)
    tmpM.makeRotationFromQuaternion(prevQ).invert();
    F.prevVP.value.multiplyMatrices(prevProj, tmpM);
    camera.getWorldQuaternion(tmpQ);
    const turned = 1 - Math.abs(tmpQ.dot(prevQ)) > 1e-9 || !camera.projectionMatrix.equals(prevProj);
    const moved = prevPos.distanceToSquared(F.camPos.value) > 0.25;
    if (turned || moved) n = Math.min(n, moved ? 4 : 16);   // rotation reprojects exactly; translation less so
    if (adv) { prevQ.copy(tmpQ); prevPos.copy(F.camPos.value); prevProj.copy(camera.projectionMatrix); }
  }
  function tick() {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (frozen !== null) clock = frozen; else if (settledOnce()) clock += dt * motion;
    fl.set(windV.x * clock, 0, windV.y * clock);
    bt = clock * boil * 0.012;                       // lobe rise, in lobe sizes per second
    F.flow.value.copy(fl); F.boilT.value = bt;
  }
  function pass(renderer, q, rt) { renderer.setRenderTarget(rt); q.render(renderer); }

  const vol = {
    shared: S, uniforms: U, frameUniforms: F,
    get texture() { return outRT.texture; },
    target: outRT,
    overlay, occluderLayer: 7,
    shadowTexture: shadowRT.texture,
    info: { noiseMs: noise.ms, frames: 0 },
    on(b) { enabled = !!b; U.on0.value = enabled ? 1 : 0; n = nr = 0; },
    reset() { n = nr = 0; vol.info.accumulated = 0; },
    setScale(s) { sc = s; n = nr = 0; },
    set(fit = {}) {
      const num = (k, u, f = x => x) => { if (typeof fit[k] === 'number') U[u].value = f(fit[k]); };
      num('base', 'base'); num('top', 'top'); num('tile', 'tile'); num('litGain', 'litGain'); num('shadeGain', 'shadeGain');
      num('worley', 'worley'); num('stretch', 'stretch'); num('anvil', 'anvil'); num('sigmaK', 'sigma', x => 0.035 * x);
      num('erode', 'erode'); num('dark', 'dark'); num('rows', 'rows'); num('flat', 'flat'); num('reach', 'reach');
      num('glow', 'glow'); num('fineK', 'fine'); num('lobes', 'lobes'); num('lobeSize', 'lobeSize'); num('soft', 'soft');
      num('merge', 'merge'); num('warmth', 'warmth'); num('haze', 'haze'); num('maxDist', 'maxDist'); num('rain', 'rain');
      if (typeof fit.boil === 'number') boil = fit.boil;
      if (typeof fit.motion === 'number') motion = fit.motion;
      if ('time' in fit) frozen = fit.time;
      if (Array.isArray(fit.wind)) windV.set(fit.wind[0], fit.wind[1]);   // wind[0], wind[1]: wind, drift velocity along world x and z, m/s
      if (Array.isArray(fit.coverR)) U.coverR.value.fromArray(fit.coverR);
      if (Array.isArray(fit.cover)) { U.cover.value.fromArray(fit.cover); }
      if (typeof fit.cover === 'number') U.cover.value.setScalar(fit.cover);
      if (Array.isArray(fit.cover) || typeof fit.cover === 'number') U.on0.value = enabled && Math.max(...U.cover.value.toArray()) > 0.001 ? 1 : 0;
      if ('layer1' in fit) {
        const l = fit.layer1;
        if (!l) U.l1b.value.w = 0;
        else {
          U.l1a.value.set(l.base ?? 8500, l.top ?? (l.base ?? 8500) + 800, l.cover ?? 0.4, 0.0025 * (l.sigma ?? 1));
          U.l1b.value.set(l.stretch ?? 0.5, l.rows ?? 0, l.tile ?? 5000, 1);
        }
      }
      if (fit.kind !== undefined) vol.kind = fit.kind;
      n = nr = 0;
    },
    render(renderer, camera, scene) {
      vol.syncSlot();   /* the bound slot's sun height, every frame, by value (also on a frame that marches nothing) */
      if (!enabled && U.l1b.value.w < 0.5) return;
      const prevRT = renderer.getRenderTarget();
      camera.updateMatrixWorld(); const ce = camera.matrixWorld.elements, camH = ce[13] + (ce[12] * ce[12] + ce[14] * ce[14]) * INV_2R;   /* the eye's altitude, as the shader's altitude() */
      const inLayer = camH > U.base.value - CLOUD_BUDGET.near && camH < U.top.value + CLOUD_BUDGET.near; vol.info.inLayer = inLayer;   /* in the layer: the march at CLOUD_BUDGET.scaleIn (a resize resets the history once) */
      ensureSize(renderer, inLayer ? Math.min(sc, CLOUD_BUDGET.scaleIn) : sc); tick();
      camUniforms(camera, true);
      F.useOcc.value = scene ? 1 : 0;
      frame++; F.frame.value = frame % 4096;
      F.jitter.value.set((0.5 + frame * 0.7548776662) % 1, (0.5 + frame * 0.5698402910) % 1);   // R2 sequence
      // each pixel gets a fresh sample every 4th frame: a running mean while still, a floor so it can follow motion
      // cost scales with what moves: once a still view has converged, march every other frame
      const lj = lightJump(); if (lj > 0.02) { n = Math.min(n, lj > 0.25 ? 4 : 8); vol.info.lightCuts = (vol.info.lightCuts ?? 0) + 1; }   /* a 2 % change in the light: the running mean follows within a few marches (n 4 or more keeps the blend at most 0.8, as a move does) */
      const st = cloudMarchStep({ frame, n, nr, marches }); vol.info.idle = st.idle;
      if (st.idle) { renderer.setRenderTarget(prevRT); vol.info.frames = frame; return; }
      /*
 * ONE ADMISSION FOR THE CLOUDS' OWN WORK ON A BUSY FRAME (light-admit.js: the frame's transient light work, a sky or shadow rebuild, passed its mark). The march
 * (with its resolve and history copy) waits at most one frame in a row, as an idle frame does (the shown clouds are the last resolve); the occluders' depth and the cloud shadow at most four.
 * A calm frame (every frame of a scene at rest) runs exactly as before. The occluders' depth is drawn only on a frame that marches (an idle frame never read it)
 */
      const LG = lightLedger(), CB = LIGHT_BUDGET.cloud;
      if (!LG.optional('cloudMarch', CB.maxSkip)) { vol.info.held = (vol.info.held ?? 0) + 1; renderer.setRenderTarget(prevRT); vol.info.frames = frame; return; }
      if (scene && (!occDrawn || LG.optional('cloudOcc', CB.shadowMaxSkip))) {   // depth of the solid objects, so rays stop at them
        occCam.copy(camera); occCam.layers.set(vol.occluderLayer);
        const om = scene.overrideMaterial; scene.overrideMaterial = occMat;
        renderer.setRenderTarget(occRT); renderer.render(scene, occCam);
        scene.overrideMaterial = om; occDrawn = true;
      }
      ({ n, nr, marches } = st); F.blend.value = st.blend; F.hasHist.value = st.hasHist; F.phase.value.set(st.phase[0], st.phase[1]);   /* every pixel of each 2 x 2 block once in 4 marches, idle frames or not */
      pass(renderer, qMarch, curRT); pass(renderer, qResolve, outRT); pass(renderer, qCopy, histRT);
      if (frame % 4 === 2) shadowDue = true;        // even frames: never skipped by the idle throttle
      if (shadowDue && LG.optional('cloudShadow', CB.shadowMaxSkip)) {   /* a busy frame passes it to the next marching frame (at most four in a row) */
        F.shCentre.value.set(F.camPos.value.x, F.camPos.value.z); if (vol.slot) { vol.slot.centre.value.copy(F.shCentre.value); vol.slot.extent.value = F.shExtent.value; }   /* carpet-blink: a bound slot (clouds.js cloudShadowSlot) follows the map */
        pass(renderer, qShadow, shadowRT); shadowDue = false;
      }
      renderer.setRenderTarget(prevRT);
      vol.info.frames = frame; vol.info.accumulated = n; vol.info.sinceReset = nr;
    },
    // ms per pass (march + resolve + copy), GPU-bound wall time over n passes
    async measure(renderer, camera, count = 30) {
      const prevRT = renderer.getRenderTarget();
      ensureSize(renderer); camUniforms(camera, false);
      pass(renderer, qMarch, curRT);
      const r = await gpuTime(renderer, i => {
        F.frame.value = (F.frame.value + 1) % 4096; F.phase.value.set(i & 1, (i >> 1) & 1);
        pass(renderer, qMarch, curRT); pass(renderer, qResolve, outRT); pass(renderer, qCopy, histRT);
      }, count);
      renderer.setRenderTarget(prevRT);
      vol.info.measuredWith = r.how;
      return r.ms;
    },
    // TSL: sun transmittance through the clouds at a world position (ground shading)
    shadowAt(posW) {
      const uvS = posW.xz.sub(F.shCentre).div(F.shExtent).add(0.5);
      const inside = uvS.x.greaterThan(0).and(uvS.x.lessThan(1)).and(uvS.y.greaterThan(0)).and(uvS.y.lessThan(1));
      return select(inside, texture(shadowRT.texture, uvS).r, float(1));
    },
    /* carpet-blink: give a shadow slot made at load (clouds.js cloudShadowSlot) this layer's shadow map: its texture node takes the map (a uniform swap, no new node), its centre and extent follow; null unbinds */
    bindShadow(slot) { if (vol.slot && vol.slot !== slot) vol.slot.unbound?.(); vol.slot = slot ?? null; if (slot) { slot.tex.value = shadowRT.texture; slot.centre.value.copy(F.shCentre.value); slot.extent.value = F.shExtent.value; vol.syncSlot(); } return vol; },
    /** the slot's sun height: the live sun the rig's old hook read (shared.sunDir.y; 1 when the layer was given none) */
    syncSlot() { const sl = vol.slot; if (!sl) return; sl.up.value = sunShared ? S.sunDir.value.y : 1; },
    dispose() { vol.slot?.unbound?.(); vol.slot = null; for (const rt of [curRT, outRT, histRT, shadowRT, occRT]) rt.dispose(); ovMat.dispose(); occMat.dispose(); for (const q of [qMarch, qResolve, qCopy, qShadow]) q.material.dispose(); },
  };
  return vol;
}
