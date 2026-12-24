// clouds-puffs.js: WHAT IT DOES Each puff is a small raymarched volume inside an instanced proxy sphere, marched at half resolution into an offscreen target (one draw call for all puffs), then composited by the same proxies drawn front to back with depth, so each pixel composites once and opaque things in front still hide the canopy. In the march, instances are sorted back to front and blended premultiplied, so overlapping puffs compose into one soft canopy with no seams: every puff fades to zero density before its proxy, so there is no edge to see where two meet. - 'cotton': spun sugar. A lumpy dense core, an airy edge that dissolves into strands wound round a per-puff axis (noise compressed along the swirl direction, ridged, thinned to filaments), light glowing right through (forward phase + low-extinction scattering), a pastel tint and a faint sugary sparkle that only shows up close. - 'cumulus': cauliflower lobes (hemispherical Worley caps, rotated octaves) that boil upward. Lighting is analytic per sample, no light march: the sun's optical depth is the chord to the puff's own boundary along the sun times a core-weighted density, then 3 scattering octaves. Why this method: a few hundred puffs at 60 fps rules out a march through the union of all puffs per pixel; splats can't give strands that dissolve with parallax; shells band at grazing angles. A per-puff march of ~12 steps pays only for the pixels a puff covers. INTERFACE const puffs = createPuffs({ THREE, TSL, points /* Float32Array xyz,radius per puff */, axes? /* Float32Array xyz per puff: the branch direction strands wind round */, seeds? /* Float32Array per puff, 0..1 */, tints? /* Float32Array rgb per puff, linear offset */, colour, glow, kind: 'cotton' | 'cumulus', sunDir?, ambient?, steps? }) puffs is an Object3D (a Mesh). puffs.set({ density, softness, fibre, lobes, glow, drift, sparkle, colour, glowColour, ambient, steps, motion, time }) — numbers 0..~1 (see cloud-presets). puffs.measure() returns the moving-camera cost; puffs.measuredStill holds the still-camera average. puffs.setPoints(points, axes?, { seed?, tint? }), puffs.instances (live per-puff arrays: P_pscale, up, seed, tint), puffs.setResolution(0.5) (march scale), resolution: 0.5 option, puffs.measure(renderer, camera, n) -> Promise<ms per draw>, puffs.dispose(). sunDir / ambient may be TSL uniform nodes (share the sky's) or THREE values. Limits (the default way, tip puffs): no clipping against opaque depth (a branch inside a puff reads as behind it); with the camera inside a puff, that puff disappears (front faces only). whole: true removes both, and the spheres. What drew them: the composite went through the front faces of the proxy spheres, each adding 1 / count of the cloud. (1) n layers of a / n are not one layer of a, so an opaque cloud read 1.00, 0.75, 0.70 where one, two, three proxies overlapped: every proxy's outline was a step of brightness; (2) land or a plant in front of a proxy's front face took that proxy's whole share away: a hard arc along the sphere; anything behind that face wore the whole cloud; (3) with the eye inside a proxy its front face is culled and the puff goes. Now the march also stores WHERE along the ray the cloud is (its mean distance and spread, coverage-weighted), the proxies are back faces held inside the near and far planes, and ONE quad lays the cloud on the picture, each pixel getting the share of the cloud in front of the thing it shows (this frame's own depth). setPoints(points, axes, {..., form: { id: Uint16Array per puff, list: [[x, y, z, yaw, wide, tall, deep, clear],...] } }): puffs of one form sit about x, y, z (their points are offsets from it), stretched along the form's own turned axes; `clear` is how many metres round the eye thin out. CREDITS Cauliflower caps after freeborn's cumulus shader (MIT, https://fragcoord.xyz/s/ciytgaml). Shared Perlin-Worley / Worley / gradient noise from clouds-cumulus.js (Athenaion, Kingsley, Schneider methods; see that header). Energy-conserving integration after Hillaire (method).

import { createCloudNoise, lobesNode, gpuTime } from './clouds-cumulus.js';
import { LIGHT_BUDGET, lightLedger } from '../speed/light-admit.js';   /* the puffs' volume update joins the clouds' one admission on busy frames */
import { depthTexture, notSkyDepth } from '../speed/depth-mode.js';
import { formInv, formFwd } from './cloud-placed.js';
import { loopEnd } from '../speed/gpu-bounds.js';   /* a loop whose end comes from a uniform stops at a constant (loopEnd), so a garbage count never hangs the card */
/* within NEAR_K x a cluster's bound the march runs at NEAR_SCALE of the canvas (the screen is then all cloud: soft anyway) */
export const NEAR_K = 1.5, NEAR_SCALE = 0.3;
/* true): noise fetches a frame the march may spend; over it the march's own resolution steps down (a cloud that fills the view is soft anyway). FETCH: a pixel of one cluster (5 steps, 1.3 puffs a sample, 4 fetches each) */
export const MARCH_BUDGET = { fetches: 12e6, perPixel: 26, scales: [0.5, 0.4, 0.3, 0.22] };
/** the march's resolution for `area` (screens of cluster, overlaps counted) on a canvas of px pixels: the largest scale within the budget; `was` holds a scale until the bill is 15 % past the edge, so the targets are not remade back and forth */
export function marchScale(area, px, base = 0.5, was = 0, B = MARCH_BUDGET) {
  const bill = (s) => area * px * s * s * B.perPixel, list = B.scales.filter((s) => s <= base + 1e-6); if (!list.length) return base;
  const s = list.find((x) => bill(x) <= B.fetches) ?? list.at(-1); return was && list.includes(was) && was !== s && (was > s ? bill(was) <= B.fetches * 1.15 : bill(s) > B.fetches * 0.85) ? was : s;
}
export const MIST_BUDGET = { fetches: 4.3e6, perPixel: 10, scales: MARCH_BUDGET.scales };
/* the rim of a laid-on cloud: from `hi` coverage it runs out to nothing at `lo` */
export const RIM = { lo: 0.0005, hi: 0.012 };
const NO_FORM = [0, 0, 0, 0, 1, 1, 1, 0, 0];
/**
 * A bank of mist (form[8] = 1 / its size): not lumps but one torn sheet in thin layers, so a sample takes 2 noise fetches for the whole cluster where a cloud takes 4 a puff. `tile`: noise tiles across its
 * width; `layer`: how fast the first fetch changes upward (low: a tear goes through the whole sheet, so it is a gap from above too), `streak`: how much narrower than long the tears are; `fine`, `sheets`, `mix`: the second fetch, its thin
 * layers upward, its share; `cut`, `soft`, `edge`: where it tears, how softly, how much more at its rim; `sun`, `back`, `shade`, `sky`: sunlit share, how much of it is left looking away from the sun, how fast the sun is lost inside,
 * the sky's share; `pale`: how much of the sun's own colour is left in it away from the sun, `glow`: how narrow the warm side toward the sun is. perPixel = 2 fetches x 5 steps.
 * It thins by REAL metres (mistLevel): its own space is stretched, and counted there a bank a quarter as tall was as thick from above as from the side.
 */
export const MIST = { tile: 1.3, layer: 1, streak: 2.4, fine: 3.3, sheets: 1.5, mix: 0.28, cut: 0.48, soft: 0.09, edge: 0.3, sun: 0.62, back: 0.3, shade: 0.25, sky: 0.52, pale: 0.35, glow: 5, nadir: 0.05, perPixel: 10 };
/** how much thinner a bank is along a ray than its own space says: own metres per world metre level in the ray's heading, over those along the ray. d: the world direction, own: the same in the bank's space, form its [.., wide, tall, deep]. A level ray: 1; near straight down the heading fades into the bank's middle stretch */
export const mistLevel = (d, own, wide, deep) => { const e = MIST.nadir * d[1] * d[1], m = 1 / (wide * deep); return Math.sqrt((own[0] ** 2 + own[2] ** 2 + e * m) / (d[0] ** 2 + d[2] ** 2 + e)) / Math.hypot(...own); };

export function createPuffs({ THREE, TSL, points, axes, seeds: seedIn, tints: tintIn, colour = '#ffc9dc', glow = '#ffe4c8', kind = 'cotton', sunDir, ambient, steps, resolution, stillEvery = 2, whole = false } = {}) {
  steps ??= kind === 'cumulus' ? 5 : 4; resolution ??= kind === 'cumulus' ? 0.5 : 0.4;
  const {
    Fn, uniform, float, int, vec2, vec3, vec4, Loop, If, Break, select, texture, texture3D, attribute, varying,
    positionGeometry, positionWorld, cameraPosition, screenCoordinate, screenUV, screenSize, cameraProjectionMatrix, cameraViewMatrix,
    property, outputStruct, viewportDepthTexture, getViewPosition, cameraProjectionMatrixInverse, Discard,
    mix, clamp, saturate, smoothstep, max, min, abs, exp, sqrt, pow, dot, cross, length, normalize, fract, floor, sin, cos,
  } = TSL;
  const NT = createCloudNoise(THREE).tex;
  const cotton = kind !== 'cumulus';
  const fall = (a, b, x) => smoothstep(a, b, x).oneMinus();     // 1 below a, 0 above b
  const asU = (v, d) => (v && v.isNode) ? v : uniform(v ?? d);

  const U = {
    density: uniform(cotton ? 1.1 : 1.4), softness: uniform(cotton ? 0.65 : 0.35), fibre: uniform(cotton ? 0.85 : 0),
    lobes: uniform(cotton ? 0.25 : 1.1), glow: uniform(cotton ? 1.3 : 0.5), drift: uniform(0.6), sparkle: uniform(cotton ? 0.5 : 0),
    colour: uniform(new THREE.Color(colour)), glowColour: uniform(new THREE.Color(glow)),
    sunDir: asU(sunDir, new THREE.Vector3(0.4, 0.6, -0.5).normalize()),
    sunCol: uniform(new THREE.Color(1.0, 0.95, 0.88)),
    ambient: asU(ambient, new THREE.Color(0.75, 0.72, 0.85)),
    time: uniform(0), boilT: uniform(0), frame: uniform(0), steps: uniform(steps, 'int'), strandWidth: uniform(2.4),
  };

  // ---- clusters: overlapping neighbours (up to 4) are marched together by one ray, summing their
  //      density. One proxy per cluster cuts the stack of blended layers per pixel, which is what the
  //      cost tracked (spread-out puffs cost a third of the same puffs overlapping), and overlapping
  //      puffs merge into one soft volume instead of compositing as separate balls.
  //      Proxies are instanced twice: the half-res march sorted back to front, the composite sorted
  //      front to back so each pixel composites once, under opaque depth.
  const MAXM = 4;
  const ico = new THREE.IcosahedronGeometry(1, 2);
  const mkGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', ico.getAttribute('position')); return g; };
  const geoIn = mkGeo(), geoOut = mkGeo();
  const quadGeo = whole ? new THREE.PlaneGeometry(2, 2) : null;   // the one quad the cloud is laid on the picture with
  // Per-cluster instanced slots (one interleaved buffer; written by writeOrder each frame, read by the proxy vertex shader): cB.xyz: P, cluster bounding-sphere centre, world m cB.w: pscale, bounding radius incl. drift margin, m cMs.xyz: P, member s centre (s = 0..3), world m cMs.w: pscale, member radius, m (0 = empty slot) cS.x/.y/.z/.w: seed of members 0/1/2/3, 0..1 cK.xyz: up, cluster branch direction (mean of members), unit cK.w: members, member count, 1..4; whole: cK.x is 1 / a mist bank's size, 0 for a cloud cT0..cT2: tint of the four members packed as 12 floats: member s, channel c at flat slot s*3+c (cT0 = m0.rgb m1.r, cT1 = m1.gb m2.rg, cT2 = m2.b m3.rgb), linear RGB offset about ±0.06 cD.xyzw / cF.xyzw: density factor and softness factor of members 0..3 (1 = the system's own; a placed cloud's Density and Softness sliders) whole: cO.xyz: the form's place, world m, cO.w: its turn, rad; cX.xyz: how wide, tall and deep it is stretched (1 = as made), cX.w: clear, m round the eye that thin out; cB and cM are then offsets from cO
  const CL_ATTRS = ['cB', 'cM0', 'cM1', 'cM2', 'cM3', 'cS', 'cK', 'cT0', 'cT1', 'cT2', 'cD', 'cF', ...(whole ? ['cO', 'cX'] : [])];
  let count = 0, src = new Float32Array(0), seeds = new Float32Array(0), axs = new Float32Array(0), tnt = new Float32Array(0), clusters = [], order = [], dns = new Float32Array(0), sft = new Float32Array(0), fid = null, forms = [NO_FORM], still = 0, wish = 0, wishM = 0, refT = 0, spanT = 1;
  const fractJS = x => x - Math.floor(x);
  // Per-puff inputs (rows; see ATTRIBUTES.md):
  //   points[i*4+0..2]: P, puff centre, world m, written by the host, read here and by the strands
  //   points[i*4+3]:    pscale, puff radius, m (> 0), written by the host
  //   axes[i*3+0..2]:   up, branch direction the strands and swirl wind round, unit vector, host (default mostly +y)
  //   seed[i]:          seed, per-puff random, 0..1, host (default a hash of the index)
  //   tint[i*3+0..2]:   tint, colour offset added to `colour`, linear RGB about ±0.06, host (default from the seed)
  function setPoints(p, ax, { seed: sIn = seedIn, tint: tIn = tintIn, dens: dIn = null, soft: fIn = null, form = null } = {}) {
    src = p; count = p.length / 4; fid = whole && form?.id?.length === count ? form.id : null; forms = fid ? form.list : [NO_FORM]; if (whole) still = -1;   // the distances' own range may move: the average starts again
    dns = new Float32Array(count); sft = new Float32Array(count);
    for (let i = 0; i < count; i++) { dns[i] = dIn && dIn.length === count ? dIn[i] : 1; sft[i] = fIn && fIn.length === count ? fIn[i] : 1; }   // per-puff density and softness factors, 1 unless the host gives them
    seeds = new Float32Array(count); axs = new Float32Array(count * 3); tnt = new Float32Array(count * 3);
    const t = new THREE.Vector3(), tk = cotton ? 0.06 : 0.02;
    for (let i = 0; i < count; i++) {
      seeds[i] = sIn && sIn.length === count ? sIn[i] : fractJS(Math.sin(i * 12.9898 + 78.233) * 43758.5453);
      // pastel drift per puff, unless the host gives a tint
      for (let c = 0; c < 3; c++) tnt[i * 3 + c] = tIn && tIn.length === count * 3 ? tIn[i * 3 + c] : Math.sin(seeds[i] * [31, 47, 59][c] + [0, 2, 4][c]) * tk;
      // branch direction if given, else mostly upright
      if (ax) t.set(ax[i * 3], ax[i * 3 + 1], ax[i * 3 + 2]); else t.set(Math.sin(seeds[i] * 17) * 0.35, 1, Math.cos(seeds[i] * 23) * 0.35);
      t.normalize(); axs[i * 3] = t.x; axs[i * 3 + 1] = t.y; axs[i * 3 + 2] = t.z;
    }
    // greedy clustering: each unassigned puff takes its nearest overlapping unassigned neighbours
    const used = new Uint8Array(count), d2 = (i, j) => (src[i * 4] - src[j * 4]) ** 2 + (src[i * 4 + 1] - src[j * 4 + 1]) ** 2 + (src[i * 4 + 2] - src[j * 4 + 2]) ** 2;
    const bySize = Array.from({ length: count }, (_, i) => i).sort((a, b) => src[b * 4 + 3] - src[a * 4 + 3]);
    clusters = [];
    for (const i of bySize) {
      if (used[i]) continue;
      used[i] = 1;
      const near = [];
      for (let j = 0; j < count; j++) if (!used[j] && (!fid || fid[i] === fid[j]) && d2(i, j) < (src[i * 4 + 3] + src[j * 4 + 3]) ** 2) near.push(j);
      near.sort((a, b) => d2(i, a) - d2(i, b));
      const m = [i, ...near.slice(0, MAXM - 1)]; m.forEach(j => { used[j] = 1; });
      const C = new THREE.Vector3();
      m.forEach(j => C.add(t.set(src[j * 4], src[j * 4 + 1], src[j * 4 + 2]))); C.multiplyScalar(1 / m.length);
      let R = 0; m.forEach(j => { R = Math.max(R, t.set(src[j * 4], src[j * 4 + 1], src[j * 4 + 2]).distanceTo(C) + src[j * 4 + 3]); });
      const K = new THREE.Vector3(); m.forEach(j => K.add(t.set(axs[j * 3], axs[j * 3 + 1], axs[j * 3 + 2]))); K.normalize();
      const f = forms[fid ? fid[i] : 0], W = new THREE.Vector3(...formFwd(f, C.x, C.y, C.z)); W.x += f[0]; W.y += f[1]; W.z += f[2];   // the world's place and reach of the cluster (no form: C and R)
      clusters.push({ m, C, R: R * 1.12, K, f, W, RW: R * 1.12 * Math.max(f[4], f[5], f[6]) });   // m: member indices; C: P of the bound, m; R: pscale of the bound, m (+12% for drift); K: up
    }
    for (const g of whole ? [geoIn] : [geoIn, geoOut]) {
      // all ten per-cluster vec4 slots live in ONE interleaved instanced buffer (stride 40 floats):
      // WebGPU allows 8 vertex buffers per pipeline, and position + 10 separate buffers would be 11
      if (g.userData.ib && g.userData.ib.array.length === clusters.length * 4 * CL_ATTRS.length) { g.instanceCount = clusters.length; continue; }   // same cluster count (a cloud moved, a slider turned): written in place, nothing allocated
      const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(clusters.length * 4 * CL_ATTRS.length), 4 * CL_ATTRS.length);
      ib.setUsage(THREE.DynamicDrawUsage);
      CL_ATTRS.forEach((a, i) => g.setAttribute(a, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
      g.userData.ib = ib; g.userData.scratch = CL_ATTRS.map(() => new Float32Array(clusters.length * 4));
      g.instanceCount = clusters.length;
    }
    order = clusters.map((_, i) => i);
    let r = 0; const c = new THREE.Vector3(), b = new THREE.Box3();
    if (whole) for (const cl of clusters) { b.expandByPoint(c.copy(cl.W).addScalar(cl.RW)); b.expandByPoint(c.copy(cl.W).addScalar(-cl.RW)); }
    else { for (let i = 0; i < count; i++) { b.expandByPoint(c.set(p[i * 4], p[i * 4 + 1], p[i * 4 + 2])); r = Math.max(r, p[i * 4 + 3]); } b.expandByScalar(r * 1.4); }
    for (const g of [geoIn, geoOut, ...(quadGeo ? [quadGeo] : [])]) { g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); }
    writeOrder();
    if (cotton) buildStrands();
  }
  function writeOrder() {
    const n = clusters.length;
    for (const [g, rev] of whole ? [[geoIn, false]] : [[geoIn, false], [geoOut, true]]) {
      const A = g.userData.scratch;                        // one plain array per slot, interleaved below
      for (let k = 0; k < n; k++) {
        const cl = clusters[order[rev ? n - 1 - k : k]], o = k * 4;
        A[0][o] = cl.C.x; A[0][o + 1] = cl.C.y; A[0][o + 2] = cl.C.z; A[0][o + 3] = cl.R;
        for (let s = 0; s < MAXM; s++) {
          const j = cl.m[s], M = A[1 + s];
          if (j === undefined) { M[o] = M[o + 1] = M[o + 2] = M[o + 3] = 0; A[5][o + s] = 0; continue; }
          M[o] = src[j * 4]; M[o + 1] = src[j * 4 + 1]; M[o + 2] = src[j * 4 + 2]; M[o + 3] = src[j * 4 + 3]; A[5][o + s] = seeds[j];
        }
        // cT0..cT2: the four members' tints packed as 12 floats (member s, channel c at flat slot s*3+c)
        for (let f = 0; f < 12; f++) { const j = cl.m[Math.floor(f / 3)]; A[7 + (f >> 2)][o + (f & 3)] = j === undefined ? 0 : tnt[j * 3 + f % 3]; }
        A[6][o] = cl.K.x; A[6][o + 1] = cl.K.y; A[6][o + 2] = cl.K.z; A[6][o + 3] = cl.m.length;
        for (let s = 0; s < MAXM; s++) { const j = cl.m[s]; A[10][o + s] = j === undefined ? 1 : dns[j]; A[11][o + s] = j === undefined ? 1 : sft[j]; }
        if (whole) { A[6][o] = cl.f[8] ?? 0; A[12].set(cl.f.slice(0, 4), o); A[13].set(cl.f.slice(4, 8), o); }
      }
      const I = g.userData.ib.array, W = CL_ATTRS.length * 4;
      for (let k = 0; k < n; k++) for (let a = 0; a < CL_ATTRS.length; a++) for (let c = 0; c < 4; c++) I[k * W + a * 4 + c] = A[a][k * 4 + c];
      g.userData.ib.needsUpdate = true;
    }
  }

  // ---- vertex: each member drifts and breathes; the cluster proxy carries them as varyings
  const driftOf = (P, seed) => {
    const t = U.time, sv = seed.mul(6.2832), a = U.drift.mul(P.w).mul(0.07);
    return P.xyz.add(vec3(sin(t.mul(0.21).add(sv)), sin(t.mul(0.17).add(sv.mul(1.7))).mul(0.6), cos(t.mul(0.19).add(sv.mul(2.3)))).mul(a));
  };
  const breatheOf = (P, seed) => P.w.mul(sin(U.time.mul(0.45).add(seed.mul(40))).mul(U.drift).mul(0.035).add(1));
  const aB = attribute('cB', 'vec4'), aS = attribute('cS', 'vec4'), aK = attribute('cK', 'vec4');
  const sComp = ['x', 'y', 'z', 'w'];
  const vM = [0, 1, 2, 3].map(s => {
    const P = attribute('cM' + s, 'vec4'), sd = aS[sComp[s]];
    return varying(vec4(driftOf(P, sd), breatheOf(P, sd)), 'vPuffM' + s);   // radius 0 = empty slot
  });
  // varyings: vPuffMs = member s drifted P.xyz + breathed pscale .w (m); vPuffS = cS seeds; vPuffK = cK.xyz up; vPuffB = cB bound; vPuffTk = cTk tints
  const vS4 = varying(aS, 'vPuffS'), vK = whole ? vec3(0, 1, 0) : varying(aK.xyz, 'vPuffK'), vB = varying(aB, 'vPuffB');
  const vT = [0, 1, 2].map(k => varying(attribute('cT' + k, 'vec4'), 'vPuffT' + k));
  const vD = varying(attribute('cD', 'vec4'), 'vPuffD'), vF = varying(attribute('cF', 'vec4'), 'vPuffF');   // per-member density and softness factors
  const aO = whole ? attribute('cO', 'vec4') : null, aX = whole ? attribute('cX', 'vec4') : null, vO = whole ? varying(aO, 'vPuffO') : null, vX = whole ? varying(aX, 'vPuffX') : null, vMi = whole ? varying(aK.x, 'vPuffMist') : null;   // vPuffMist: 1 / a mist bank's size, 0 for a cloud
  /** a world offset into the puffs' own space (back = false) or out of it, as formInv and formFwd */
  const bend = (p, yaw, k, back) => { const c = cos(yaw), s = sin(yaw), x = p.x.mul(c).sub(p.z.mul(s)), z = p.x.mul(s).add(p.z.mul(c)), a = back ? x.mul(k.x) : x.div(k.x), b = back ? z.mul(k.z) : z.div(k.z);
    return vec3(a.mul(c).add(b.mul(s)), back ? p.y.mul(k.y) : p.y.div(k.y), b.mul(c).sub(a.mul(s))); };
  const uRef = uniform(0), uSpan = uniform(1), moments = whole ? property('vec4', 'puffWhere') : null;   // whole: distances are kept as (m - uRef) / uSpan, so half floats hold them
  const tintOf = s => vec3(...[0, 1, 2].map(c => vT[(s * 3 + c) >> 2][sComp[(s * 3 + c) & 3]]));   // member s's tint

  // ---- density in puff-local units (radius 1)
  const lobeSize = float(0.42);
  const densityAt = Fn(([l, seed, fpL, axIn, sf]) => {
    const r = length(l).toVar();
    const out = float(0).toVar();
    if (cotton) {
      // swirl round the branch axis: candy floss wound on a stick
      const ax = normalize(axIn);
      const tg = normalize(cross(ax, l).add(vec3(1e-4, 0, 0)));
      const swirl = U.time.mul(0.03);
      const q = l.mul(1.9).add(seed.mul(7.1)).add(ax.mul(swirl)).toVar();
      const qs = q.sub(tg.mul(dot(q, tg).mul(0.88)));               // compress along the swirl: strands
      const n = texture3D(NT, qs.mul(0.5), float(0)).a;
      // fbm sits near 0.5, so filaments live at its zero crossings: sharpen around them
      const strands = pow(saturate(float(1).sub(abs(n.mul(2).sub(1)).mul(mix(float(2), float(7), U.fibre)))), 2);
      const lt = texture3D(NT, l.mul(0.55).add(seed.mul(3.3)).add(vec3(0, U.boilT.mul(0.2), 0)), float(0));   // one fetch: lumps + lobes
      // a lumpy core whose radius rides on the lumps and caps; airy strands reach out past it
      const lobe = lt.r.mul(U.lobes);
      const coreR = float(0.5).add(lt.g.sub(0.5).mul(0.3)).add(lobe.mul(0.18)).toVar();
      const soft = mix(float(0.12), float(0.42), saturate(U.softness.mul(sf)));
      const core = fall(coreR.sub(soft), coreR.add(0.04), r);
      const wisp = fall(0.55, 0.96, r).mul(strands);
      out.assign(core.mul(float(1).sub(U.fibre.mul(0.35).mul(strands.oneMinus())))
        .add(wisp.mul(U.fibre).mul(core.oneMinus()).mul(1.2)));
    } else {
      const lobe = lobesNode(TSL, THREE, NT, l, lobeSize, fpL, vec3(0, U.boilT, 0), 3).mul(U.lobes);
      const n = texture3D(NT, l.mul(1.3).add(seed.mul(5.0)).sub(vec3(0, U.boilT.mul(0.8), 0)), float(0)).a;
      const sdf = r.sub(0.5).sub(lobe.mul(0.95)).sub(abs(n.mul(2).sub(1)).oneMinus().mul(0.06)).add(fall(-0.6, 0.1, l.y).mul(0.2));
      out.assign(saturate(sdf.negate().div(mix(float(0.03), float(0.3), saturate(U.softness.mul(sf))))));
    }
    return out.mul(fall(0.86, 1.0, r));                  // zero before the boundary: no seams
  });

  /** one sample of a mist bank: { sig, Ls } from the cluster's puffs as one smooth body, torn by 2 fetches (MIST) */
  const mistAt = (p, sun, cosT, thinRay, thinSun, turn) => {
    const body = float(0).toVar(), sig = float(0).toVar(), tau = float(0).toVar(), tint = vec3(0).toVar();
    for (let s = 0; s < MAXM; s++) {
      const R = max(vM[s].w, 1e-3), l = p.sub(vM[s].xyz).div(R).toVar(), ll = dot(l, l).toVar(), w = saturate(ll.oneMinus()).mul(vM[s].w.greaterThan(0).select(1, 0)).toVar(); w.mulAssign(w);
      const sg = U.density.mul(vD[sComp[s]]).mul(9).div(R), bs = dot(l, sun), chord = max(bs.negate().add(sqrt(max(bs.mul(bs).sub(ll).add(1), 0))), 0);
      body.addAssign(w); sig.addAssign(w.mul(sg)); tau.addAssign(w.mul(chord).mul(R).mul(sg)); tint.addAssign(tintOf(s).mul(w));
    }
    const bo = max(body, 1e-3), b1 = saturate(body.mul(1.6)).toVar(), out = float(0).toVar(), Ls = vec3(0).toVar();
    If(b1.greaterThan(0.002), () => {
      const q = vec3(p.x.mul(turn.x).sub(p.z.mul(turn.y)), p.y, p.x.mul(turn.y).add(p.z.mul(turn.x))).mul(vMi).mul(MIST.tile).add(vec3(U.time.mul(U.drift).mul(0.004), 0, 0)).toVar();
      const n = mix(texture3D(NT, q.mul(vec3(1, MIST.layer, MIST.streak)), float(0)).a, texture3D(NT, q.mul(vec3(MIST.fine, MIST.fine * MIST.sheets, MIST.fine)), float(0)).a, MIST.mix), w = mix(float(0.4), float(1), saturate(U.softness.mul(vF.x))).mul(MIST.soft);
      out.assign(sig.div(bo).mul(thinRay).mul(b1).mul(smoothstep(w.negate().add(MIST.cut), w.add(MIST.cut), n.add(b1.sub(1).mul(MIST.edge)))));
      const lum = (c) => max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4), deep = (c) => mix(c, c.mul(c).div(lum(c)), 0.4);   // the sky's own colour a little deeper: blue where only the sky reaches. The sun's was too, and an evening sun (1.4, 0.7, 0.2) turned the whole sheet salmon: now pale, and its own colour only toward it
      const sunC = mix(vec3(lum(U.sunCol)), U.sunCol, pow(saturate(cosT.mul(0.5).add(0.5)), MIST.glow).mul(1 - MIST.pale).add(MIST.pale));
      const face = pow(saturate(cosT.mul(0.5).add(0.5)), 3).mul(1 - MIST.back).add(MIST.back);
      Ls.assign(sunC.mul(face).mul(exp(tau.div(bo).mul(thinSun).mul(-MIST.shade))).mul(MIST.sun).add(deep(U.ambient).mul(MIST.sky)).mul(saturate(U.colour.add(tint.div(bo)))));
    });
    return { sig: out, Ls };
  };

  const hg = (g, c) => float(1 - g * g).div(pow(float(1 + g * g).sub(c.mul(2 * g)), 1.5));

  const fragment = Fn(() => {
    const rdW = normalize(positionWorld.sub(cameraPosition)).toVar(), bent = whole ? bend(rdW, vO.w, vX.xyz, false).toVar() : null, kW = whole ? length(bent).toVar() : null;   // kW: own-space metres per world metre along this ray
    const ro = whole ? bend(cameraPosition.sub(vO.xyz), vO.w, vX.xyz, false).toVar() : cameraPosition, rd = whole ? bent.div(kW).toVar() : rdW;
    const M1 = float(0).toVar(), M2 = float(0).toVar();
    const oc = ro.sub(vB.xyz), Rb = vB.w;
    const b = dot(oc, rd), cc = dot(oc, oc).sub(Rb.mul(Rb));
    const disc = b.mul(b).sub(cc);
    const sq = sqrt(max(disc, 0));
    const tn = max(b.negate().sub(sq), 0), tf = b.negate().add(sq);
    const N = loopEnd(U.steps, 256);
    const dt = tf.sub(tn).div(float(N)).toVar();
    const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy.add(U.frame.mul(5.588238)), vec2(0.06711056, 0.00583715)))));
    const sunW = normalize(U.sunDir), sun = whole ? normalize(bend(sunW, vO.w, vX.xyz, false)).toVar() : sunW;
    const cosT = dot(rdW, sunW);
    const lvl = (d, own) => { const e = d.y.mul(d.y).mul(MIST.nadir); return sqrt(dot(own.xz, own.xz).add(e.div(vX.x.mul(vX.z))).div(dot(d.xz, d.xz).add(e))).div(length(own)); };   // mistLevel
    const thinRay = whole ? lvl(rdW, bent).toVar() : null, thinSun = whole ? lvl(sunW, bend(sunW, vO.w, vX.xyz, false).toVar()).toVar() : null, turn = whole ? vec2(cos(vO.w), sin(vO.w)).toVar() : null;   // turn: the tears run along the bank
    const ph0 = mix(hg(0.2, cosT), hg(0.75, cosT), cotton ? 0.6 : 0.35);
    const ph1 = mix(hg(0.1, cosT), hg(0.4, cosT), 0.3);
    const T = float(1).toVar(), L = vec3(0).toVar();
    const dist = length(oc);
    If(disc.greaterThan(0), () => {
      Loop({ start: int(0), end: N, type: 'int', condition: '<' }, ({ i }) => {
        If(T.lessThan(0.04), () => { Break(); });
        const tP = tn.add(dt.mul(float(i).add(ign))).toVar(), p = ro.add(rd.mul(tP)).toVar();
        const thin = whole ? smoothstep(0, max(vX.w, 1e-3), tP.div(kW)).toVar() : null;   // clear round the eye
        const sigT = float(0).toVar(), S = vec3(0).toVar();      // summed extinction, extinction-weighted radiance
        const puffsAt = () => { for (let s = 0; s < MAXM; s++) {
          const M = vM[s], R = max(M.w, 1e-3), seed = vS4[sComp[s]];
          const l = p.sub(M.xyz).div(R).toVar();
          If(M.w.greaterThan(0).and(dot(l, l).lessThan(1)), () => {    // only members that contain the sample
            const dens = densityAt(l, seed, dist.mul(0.002).div(R).add(0.02), vK, vF[sComp[s]]);
            const sigma = U.density.mul(vD[sComp[s]]).mul(cotton ? 3.2 : 9).div(R);     // per metre, radius-relative
            // sun optical depth: chord to this member's sphere along the sun, core-weighted
            const bs = dot(l, sun), cs = dot(l, l).sub(1);
            const chord = max(bs.negate().add(sqrt(max(bs.mul(bs).sub(cs), 0))), 0);
            const rr = length(l);
            const tau = chord.mul(R).mul(sigma).mul(mix(float(0.55), float(0.2), saturate(rr))).mul(cotton ? 0.6 : 1);
            const ms = exp(tau.negate()).mul(ph0).add(exp(tau.mul(-0.3)).mul(ph1).mul(0.55)).add(exp(tau.mul(-0.08)).mul(0.3));
            const amb = U.ambient.mul(l.y.mul(0.25).add(0.85)).mul(cotton ? 0.75 : 1);
            const inner = U.glowColour.mul(U.glow).mul(exp(tau.mul(-0.35))).mul(ph0.mul(0.35).add(0.15));   // backlight glows through thin parts
            const tint = tintOf(s);                              // per-puff tint (host-settable; default from the seed)
            let Ls = U.sunCol.mul(ms).add(amb).mul(saturate(U.colour.add(tint))).add(inner);
            if (cotton) {
              const g = floor(l.mul(38).add(seed.mul(91)));
              const h = fract(sin(dot(g, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
              const tw = sin(U.time.mul(1.3).add(h.mul(60))).mul(0.5).add(0.5);
              const near = saturate(float(0.06).div(dist.mul(0.002).div(R).add(0.02)).sub(0.5));
              Ls = Ls.add(U.sunCol.mul(smoothstep(0.985, 1.0, h).mul(tw).mul(U.sparkle).mul(near).mul(6)));
            }
            const se = whole ? dens.mul(sigma).mul(thin) : dens.mul(sigma);
            sigT.addAssign(se); S.addAssign(Ls.mul(se));
          });
        } };
        if (whole) If(vMi.greaterThan(0), () => { const m = mistAt(p, sun, cosT, thinRay, thinSun, turn); sigT.assign(m.sig.mul(thin)); S.assign(m.Ls.mul(sigT)); }).Else(puffsAt); else puffsAt();
        If(sigT.greaterThan(1e-4), () => {
          const Tst = exp(sigT.mul(dt).negate());
          L.addAssign(S.div(sigT).mul(T.mul(Tst.oneMinus())));
          if (whole) { const w = T.mul(Tst.oneMinus()), x = tP.div(kW).sub(uRef).div(uSpan).toVar(), h = dt.div(kW).div(uSpan); M1.addAssign(w.mul(x)); M2.addAssign(w.mul(x.mul(x).add(h.mul(h).div(12)))); }
          T.mulAssign(Tst);
        });
      });
    });
    if (whole) moments.assign(vec4(M1, M2, 0, T.oneMinus()));   // where the cloud is along the ray: coverage-weighted first and second moment
    // puff march output (rtCur -> rt / rtHist, sampled by the composite): .rgb Cd premultiplied radiance, linear; .a Alpha, coverage 0..1
    return vec4(L, T.oneMinus());
  });

  const proxyPos = () => Fn(() => (whole ? bend(positionGeometry.mul(aB.w).mul(1.04).add(aB.xyz), aO.w, aX.xyz, true).add(aO.xyz) : positionGeometry.mul(vB.w).mul(1.04).add(vB.xyz)))();   // icosphere inradius < 1
  const mat = new THREE.NodeMaterial();
  mat.positionNode = proxyPos();
  if (whole) mat.vertexNode = Fn(() => { const c = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(proxyPos(), 1)).toVar(); return vec4(c.xy, c.w.mul(0.5), c.w); })();   // never cut by the near or the far plane
  mat.fragmentNode = whole ? outputStruct(fragment(), moments) : fragment();
  mat.transparent = true; mat.depthWrite = false; mat.depthTest = false; mat.side = whole ? THREE.BackSide : THREE.FrontSide;   // back faces: the eye may be inside
  const premult = m => {
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  };
  premult(mat);
  const inner = new THREE.Mesh(geoIn, mat);
  inner.frustumCulled = false; inner.name = 'cloud-march';   // the name its pass has in the card's bill (frame-bill.js)
  const pScene = new THREE.Scene(); pScene.add(inner);
  // the composite no longer writes depth. Each pixel still composites once: the proxies covering it are counted here (additive, no depth) and the composite divides by the count.
  const cntMat = new THREE.NodeMaterial(); cntMat.positionNode = Fn(() => positionGeometry.mul(vB.w).mul(1.04).add(vB.xyz))(); cntMat.fragmentNode = Fn(() => vec4(1, 1, 1, 1))();
  cntMat.transparent = true; cntMat.depthWrite = false; cntMat.depthTest = false; cntMat.side = THREE.FrontSide; cntMat.blending = THREE.CustomBlending; cntMat.blendSrc = cntMat.blendDst = cntMat.blendSrcAlpha = cntMat.blendDstAlpha = THREE.OneFactor;
  const cntMesh = new THREE.Mesh(geoIn, cntMat); cntMesh.frustumCulled = false; const cScene = new THREE.Scene(); cScene.add(cntMesh);

  // ---- the half-res pass, run from the composite material's updateBefore (the ReflectorNode pattern)
  let resScale = resolution;
  const mkRT = (n = 1) => { const r = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, count: n }); for (const x of r.textures) x.minFilter = x.magFilter = THREE.LinearFilter; return r; }, nT = whole ? 2 : 1;
  const rtCur = mkRT(nT), rt = mkRT(nT), rtHist = mkRT(nT), rtN = whole ? null : mkRT(), rts = [rtCur, rt, rtHist, rtN].filter(Boolean);   // rtN:.r how many composite proxies cover the pixel
  // accumulation: a few jittered steps a frame, averaged while the camera is still (cost scales with what moves)
  const blend = uniform(1);
  const accMat = new THREE.NodeMaterial();
  const accOf = i => mix(texture(rtHist.textures[i], screenUV, float(0)), texture(rtCur.textures[i], screenUV, float(0)), blend), cpyOf = i => texture(rt.textures[i], screenUV, float(0));
  accMat.fragmentNode = whole ? outputStruct(accOf(0), accOf(1)) : Fn(() => accOf(0))();
  const cpyMat = new THREE.NodeMaterial();
  cpyMat.fragmentNode = whole ? outputStruct(cpyOf(0), cpyOf(1)) : Fn(() => cpyOf(0))();
  const qAcc = new THREE.QuadMesh(accMat), qCpy = new THREE.QuadMesh(cpyMat);
  let forceMoving = false, drawnOnce = false, lastAt = 0; const lastM = new THREE.Matrix4(), lastP = new THREE.Matrix4();
  const dbs = new THREE.Vector2(), clr = new THREE.Color();
  class PuffPassNode extends THREE.Node {
    constructor() { super('vec4'); this.updateBeforeType = THREE.NodeUpdateType.RENDER; }
    updateBefore(frame) {
      const { renderer, camera } = frame;
      if (!camera) return;
      mesh.update(camera);
      renderer.getDrawingBufferSize(dbs);
      if (whole) { const px = dbs.x * dbs.y; wish = marchScale(mesh.area, px, resScale, wish); wishM = marchScale(mesh.mistArea, px, resScale, wishM, MIST_BUDGET); }   // the mist's own, smaller budget: flat and soft, it needs no more
      const rs = Math.min(whole ? Math.min(wish, wishM) : resScale, mesh.near ? NEAR_SCALE : 1), w = Math.max(1, Math.round(dbs.x * rs)), h = Math.max(1, Math.round(dbs.y * rs));
      if (rt.width !== w || rt.height !== h) { for (const r of rts) r.setSize(w, h); still = whole ? -1 : 0; drawnOnce = false; }
      camera.updateMatrixWorld();
      if (!forceMoving && lastM.equals(camera.matrixWorld) && lastP.equals(camera.projectionMatrix)) still++; else still = 0;
      if (whole) { const now = performance.now(); if (still === 0 && now - lastAt > 250) drawnOnce = false; lastAt = now; }   // back in view from elsewhere: drawn now, never the old picture
      lastM.copy(camera.matrixWorld); lastP.copy(camera.projectionMatrix);
      blend.value = Math.max(1 / (still + 1), 0.15);
      const prevRT = renderer.getRenderTarget(), prevMRT = renderer.getMRT(), prevAuto = renderer.autoClear;
      renderer.getClearColor(clr); const prevAlpha = renderer.getClearAlpha();
      // a still, converged canopy only needs refreshing every other frame (drift is slow)
      /* a busy frame (light-admit.js) lets the update wait one frame in a row (the shown canopy is the last accumulation); never the first draw after a resize */
      if ((still < 24 || still % stillEvery === 0) && (!drawnOnce || lightLedger().optional('cloudPuffs', LIGHT_BUDGET.cloud.maxSkip))) {
        drawnOnce = true; uRef.value = refT; uSpan.value = spanT;
        renderer.setMRT(null); renderer.setRenderTarget(rtCur); renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
        renderer.render(pScene, camera);
        if (rtN) { renderer.setRenderTarget(rtN); renderer.render(cScene, camera); }
        renderer.setRenderTarget(rt); qAcc.render(renderer);
        renderer.setRenderTarget(rtHist); qCpy.render(renderer);
      }
      renderer.setClearColor(clr, prevAlpha); renderer.autoClear = prevAuto; renderer.setRenderTarget(prevRT); renderer.setMRT(prevMRT);
    }
    setup() { return whole ? layOnce() : texture(rt.texture, screenUV).div(max(texture(rtN.texture, screenUV).r, 1)); }
  }
  /** whole: the cloud laid on the picture once a pixel: the share of it that lies in front of what the pixel shows. Its own depth copy (the water's effectDepth is taken later in the frame, after the water) */
  const depthT = whole ? viewportDepthTexture(undefined, null, depthTexture(THREE)) : null;
  const layOnce = Fn(() => {
    const c = texture(rt.textures[0], screenUV).toVar(), m = texture(rt.textures[1], screenUV).toVar();
    Discard(c.a.lessThan(RIM.lo));   // no cloud here: the other targets of the pass (glow, velocity) keep what they hold
    const d = depthT.sample(screenUV).x.toVar(), t = length(getViewPosition(screenUV, d, cameraProjectionMatrixInverse)).sub(uRef).div(uSpan);
    const w = max(m.a, 1e-4), mean = m.x.div(w).toVar(), half = max(sqrt(max(m.y.div(w).sub(mean.mul(mean)), 0)).mul(2), float(0.3).div(uSpan)).toVar();   // the share of the cloud nearer than t: a smooth step over two spreads each way
    return c.mul(smoothstep(RIM.lo, RIM.hi, c.a)).mul(select(notSkyDepth(TSL, d), smoothstep(mean.sub(half), mean.add(half), t), float(1)));
  });
  const comp = new THREE.NodeMaterial();
  if (whole) comp.vertexNode = vec4(positionGeometry.xy, 0.5, 1); else comp.positionNode = proxyPos();
  comp.fragmentNode = new PuffPassNode();
  comp.transparent = true; comp.depthWrite = false; comp.depthTest = !whole; comp.side = THREE.FrontSide;
  premult(comp);

  // ---- spun-sugar strands (cotton only): soft screen-space ribbons ~2.4 px wide with a smooth
  //      cross-section (anti-aliased, silky rather than scratchy), wound helically round the
  //      branch axis, so the strands of neighbouring puffs on one twig line up like floss on a stick.
  //      Drawn just before the composite: thin edges show them whole, dense cores veil them.
  let strandsMesh = null;
  const STRANDS = 48, SEG = 12;
  const quad = new THREE.BufferGeometry();
  // ribbon quad: position.x along, 0 = segment start, 1 = end (blends curveu); position.y across, -1..1 across the ribbon width; .z unused
  quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 2, 1, 3]);
  const strandGeo = new THREE.InstancedBufferGeometry();
  strandGeo.index = quad.index; strandGeo.setAttribute('position', quad.getAttribute('position'));
  function buildStrands() {
    const n = count * STRANDS * SEG;
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4), PF = new Float32Array(n * 4), AX = new Float32Array(n * 4), TN = new Float32Array(n * 4);
    let w = 0, rs = 12345;
    const rnd = () => (rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296;
    const ax = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const sv = seeds[i];
      ax.set(axs[i * 3], axs[i * 3 + 1], axs[i * 3 + 2]);
      u.set(Math.abs(ax.y) < 0.9 ? 0 : 1, Math.abs(ax.y) < 0.9 ? 1 : 0, 0).cross(ax).normalize(); v.crossVectors(ax, u);
      for (let s = 0; s < STRANDS; s++) {
        const rho = 0.72 + Math.sqrt(rnd()) * 0.5, y0 = (rnd() * 2 - 1) * 0.75 * Math.sqrt(Math.max(0.08, 1.45 - rho * rho));
        const phi0 = rnd() * 6.2832, span = 1.2 + rnd() * 2.6, wob = rnd(), pitch = (0.12 + rnd() * 0.2) * (rnd() < 0.5 ? -1 : 1);
        const P = a => {
          const ph = phi0 + span * a, rr = rho * (1 + 0.06 * Math.sin(a * 9.4 + wob * 6));
          return q.copy(u).multiplyScalar(Math.cos(ph) * rr).addScaledVector(v, Math.sin(ph) * rr).addScaledVector(ax, y0 + pitch * span * (a - 0.5));
        };
        for (let k = 0; k < SEG; k++, w++) {
          const a0 = k / SEG, a1 = (k + 1) / SEG;
          let p = P(a0); A[w * 4] = p.x; A[w * 4 + 1] = p.y; A[w * 4 + 2] = p.z; A[w * 4 + 3] = a0;
          p = P(a1); B[w * 4] = p.x; B[w * 4 + 1] = p.y; B[w * 4 + 2] = p.z; B[w * 4 + 3] = a1;
          PF[w * 4] = src[i * 4]; PF[w * 4 + 1] = src[i * 4 + 1]; PF[w * 4 + 2] = src[i * 4 + 2]; PF[w * 4 + 3] = src[i * 4 + 3];
          AX[w * 4] = sv; AX[w * 4 + 1] = ax.x; AX[w * 4 + 2] = ax.y; AX[w * 4 + 3] = ax.z;
          TN[w * 4] = tnt[i * 3]; TN[w * 4 + 1] = tnt[i * 3 + 1]; TN[w * 4 + 2] = tnt[i * 3 + 2]; TN[w * 4 + 3] = 0;
        }
      }
    }
    // Per-segment instanced slots (written once by buildStrands, read by the ribbon vertex shader):
    //   sA.xyz / sB.xyz: rest, segment start / end in puff-local units (radius 1) before swirl and drift, about -1.2..1.2
    //   sA.w / sB.w:     curveu, position along the strand at start / end, 0..1
    //   sPuff.xyz: P, owning puff centre, world m      sPuff.w: pscale, owning puff radius, m
    //   sSeed.x: seed, owning puff seed, 0..1           sSeed.yzw: up, branch direction the strand winds round, unit
    //   sTint.xyz: tint, owning puff tint, linear RGB offset about ±0.06   sTint.w: unused 0
    strandGeo.setAttribute('sA', new THREE.InstancedBufferAttribute(A, 4));
    strandGeo.setAttribute('sB', new THREE.InstancedBufferAttribute(B, 4));
    strandGeo.setAttribute('sPuff', new THREE.InstancedBufferAttribute(PF, 4));
    strandGeo.setAttribute('sSeed', new THREE.InstancedBufferAttribute(AX, 4));
    strandGeo.setAttribute('sTint', new THREE.InstancedBufferAttribute(TN, 4));
    strandGeo.instanceCount = n;
    strandGeo.boundingSphere = geoIn.boundingSphere;
  }
  if (cotton) {
    const sA = attribute('sA', 'vec4'), sB = attribute('sB', 'vec4'), sP = attribute('sPuff', 'vec4'), sSA = attribute('sSeed', 'vec4');
    const sS = sSA.x, sK = sSA.yzw;
    // slow swirl round the branch axis (Rodrigues), then drift and breathe with the puff
    const place = L => {
      const ang = U.time.mul(0.04).mul(sS.add(0.5)), c = cos(ang), s = sin(ang);
      const r = L.mul(c).add(cross(sK, L).mul(s)).add(sK.mul(dot(sK, L)).mul(c.oneMinus()));
      return driftOf(sP, sS).add(r.mul(breatheOf(sP, sS)));
    };
    const g = positionGeometry;
    const wA = place(sA.xyz), wB = place(sB.xyz);
    const VP = cameraProjectionMatrix.mul(cameraViewMatrix);
    const cA = VP.mul(vec4(wA, 1)), cB = VP.mul(vec4(wB, 1));
    const smat = new THREE.NodeMaterial();
    smat.vertexNode = Fn(() => {
      const c = mix(cA, cB, g.x);
      const dir = normalize(cB.xy.div(cB.w).sub(cA.xy.div(cA.w)).mul(screenSize).add(vec2(1e-5, 0)));
      const off = vec2(dir.y.negate(), dir.x).mul(g.y).mul(U.strandWidth).div(screenSize);
      return vec4(c.xy.add(off.mul(c.w)), c.z, c.w);
    })();
    // varyings: vStrandX across -1..1; vStrandT curveu 0..1; vStrandW P world m; vStrandS seed; vStrandTint tint
    const vAcross = varying(g.y, 'vStrandX'), vT = varying(mix(sA.w, sB.w, g.x), 'vStrandT');
    const vW = varying(mix(wA, wB, g.x), 'vStrandW'), vSs = varying(sS, 'vStrandS'), vTn = varying(attribute('sTint', 'vec4').xyz, 'vStrandTint');
    smat.fragmentNode = Fn(() => {
      const rd = normalize(vW.sub(cameraPosition)), sun = normalize(U.sunDir);
      const ct = dot(rd, sun);
      const ph = mix(hg(0.1, ct), hg(0.7, ct), 0.55);                    // threads light up against the sun
      const alb = saturate(U.colour.add(vTn));                          // per-puff tint
      const h = fract(sin(vT.mul(91.7).add(vSs.mul(517.3))).mul(43758.5453));
      const spark = smoothstep(0.993, 1.0, h).mul(sin(U.time.mul(2.1).add(h.mul(50))).mul(0.5).add(0.5)).mul(U.sparkle).mul(4);
      const col = alb.mul(U.ambient.mul(0.45).add(U.sunCol.mul(ph))).add(U.glowColour.mul(U.glow).mul(0.2)).add(U.sunCol.mul(spark));
      const prof = vAcross.mul(vAcross).oneMinus().max(0);                 // smooth cross-section: no aliasing
      const a = sin(vT.mul(Math.PI)).mul(U.fibre).mul(0.42).mul(prof.mul(prof));
      return vec4(col.mul(a), 0);                                        // additive glow
    })();
    smat.transparent = true; smat.depthWrite = false; smat.depthTest = true; smat.side = THREE.DoubleSide;
    smat.blending = THREE.CustomBlending; smat.blendSrc = THREE.OneFactor; smat.blendDst = THREE.OneFactor;
    smat.blendSrcAlpha = THREE.ZeroFactor; smat.blendDstAlpha = THREE.OneFactor;
    strandsMesh = new THREE.Mesh(strandGeo, smat);
    strandsMesh.frustumCulled = false; strandsMesh.renderOrder = 9;
  }

  const mesh = new THREE.Mesh(whole ? quadGeo : geoOut, comp);
  mesh.frustumCulled = whole;   // whole: out of view nothing is marched (the quad's bounds are the clouds')
  if (whole) { mesh.raycast = () => {}; mesh.clusterGeometry = geoIn; mesh.matrixAutoUpdate = false; }
  mesh.renderOrder = 10;
  mesh.name = 'puffs:' + (cotton ? 'cotton' : 'cumulus');
  setPoints(points || new Float32Array([0, 0, 0, 1]), axes);
  if (strandsMesh) mesh.add(strandsMesh);

  // ---- per-frame: clock, sort
  let motion = 1, frozen = null, clock = 0, last = performance.now(), frame = 0;
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) motion = 0.04; } catch {}
  const v = new THREE.Vector3();
  let dists = new Float32Array(0);
  /** whole: how far each cluster is, which the eye is at, the range the distances are kept in, and the screens they fill together (mesh.area: what the march's resolution is chosen by) */
  const fw = new THREE.Vector3();
  function survey(camera, eye) {
    let near = false, lo = 1e9, hi = 1, area = 0, mistA = 0; camera.getWorldDirection(fw); const e = camera.projectionMatrix.elements, kx = e[0], ky = e[5];
    for (let i = 0; i < clusters.length; i++) {
      const q = clusters[i], dx = q.W.x - eye.x, dy = q.W.y - eye.y, dz = q.W.z - eye.z, d = Math.hypot(dx, dy, dz), o = formInv(q.f, eye.x - q.f[0], eye.y - q.f[1], eye.z - q.f[2]), own = Math.hypot(o[0] - q.C.x, o[1] - q.C.y, o[2] - q.C.z);
      dists[i] = d * d; if (own < q.R * NEAR_K) near = true; lo = Math.min(lo, d - q.RW); hi = Math.max(hi, d + q.RW);
      const was = area; if (own <= q.R * 1.1) area += 1; else if (dx * fw.x + dy * fw.y + dz * fw.z > -q.RW) { const up = Math.abs(dy) / d, h = Math.max(q.f[4], q.f[6]) * q.R, vt = Math.hypot(q.f[5] * q.R * Math.sqrt(1 - up * up), h * up); area += Math.min(1, (Math.PI / 4) * (h * vt * kx * ky) / (d * d)); }
      if (q.f[8]) { mistA += area - was; area = was + (area - was) * (MIST.perPixel / MARCH_BUDGET.perPixel); }   // a bank's pixels cost less: counted by their fetches
    }
    refT = Math.max(0, lo); spanT = Math.max(1, hi - refT); mesh.area = area; mesh.mistArea = mistA; return near;
  }
  mesh.area = mesh.mistArea = 0;
  mesh.update = camera => {
    const now = performance.now(), dtS = Math.min(0.1, (now - last) / 1000); last = now;
    clock = frozen !== null ? frozen : clock + dtS * motion;
    U.time.value = clock; U.boilT.value = clock * 0.02; U.frame.value = ++frame % 4096;
    camera.getWorldPosition(v);
    if (dists.length !== clusters.length) dists = new Float32Array(clusters.length);
    let near = false;
    if (whole) near = survey(camera, v);
    else for (let i = 0; i < clusters.length; i++) { dists[i] = clusters[i].C.distanceToSquared(v); if (dists[i] < (clusters[i].R * NEAR_K) ** 2) near = true; }
    mesh.near = near;   /* an eye at a cloud fills the screen with stacked proxies, each marched: the march drops to NEAR_SCALE */
    order.sort((a, b) => dists[b] - dists[a]);
    writeOrder();
  };
  mesh.uniforms = U;
  mesh.setPoints = setPoints;
  // per-instance read-back: the live arrays (edit, then call setPoints(points, up, { seed, tint }) to apply)
  Object.defineProperty(mesh, 'instances', { get: () => ({ count, P_pscale: src, up: axs, seed: seeds, tint: tnt }) });
  mesh.setResolution = s => { resScale = s; };
  mesh.setStillEvery = n => { stillEvery = Math.max(1, Math.round(n)); };   // a converged still camera marches every n-th frame (placed clouds: 4)
  Object.defineProperty(mesh, "clusterCount", { get: () => clusters.length });
  mesh.set = (o = {}) => {
    for (const k of ['density', 'softness', 'fibre', 'lobes', 'glow', 'drift', 'sparkle', 'strandWidth']) if (typeof o[k] === 'number') U[k].value = o[k];
    if (o.colour !== undefined) U.colour.value.set(o.colour);
    if (o.glowColour !== undefined) U.glowColour.value.set(o.glowColour);
    if (o.sunColour !== undefined && U.sunCol.value.set) U.sunCol.value.set(o.sunColour);
    if (o.ambient !== undefined && U.ambient.value && U.ambient.value.set) U.ambient.value.set(o.ambient);
    if (typeof o.steps === 'number') U.steps.value = o.steps;
    if (typeof o.resolution === 'number') resScale = o.resolution;
    if (typeof o.motion === 'number') motion = o.motion;
    if ('time' in o) frozen = o.time;
  };
  // ms per draw of all puffs (half-res march + composite), GPU-bound wall time; the empty scene is subtracted
  mesh.measure = async (renderer, camera, n = 30) => {
    const sc = new THREE.Scene(), parent = mesh.parent; sc.add(mesh);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.RenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
    const prev = renderer.getRenderTarget(), empty = new THREE.Scene();
    const draw = s => () => { renderer.setRenderTarget(target); renderer.render(s, camera); };
    const base = await gpuTime(renderer, draw(empty), n);
    forceMoving = true; const full = await gpuTime(renderer, draw(sc), n); forceMoving = false;   // worst case: camera moving
    draw(sc)(); still = 30; const calm = await gpuTime(renderer, draw(sc), n);                      // camera still, converged
    mesh.measuredStill = Math.max(0, calm.ms - base.ms);
    renderer.setRenderTarget(prev); target.dispose();
    if (parent) parent.add(mesh);
    mesh.measuredWith = full.how;
    return Math.max(0, full.ms - base.ms);
  };
  mesh.dispose = () => { geoIn.dispose(); geoOut.dispose(); mat.dispose(); comp.dispose(); for (const r of rts) r.dispose(); quadGeo?.dispose(); accMat.dispose(); cntMat.dispose(); cpyMat.dispose(); strandGeo.dispose(); strandsMesh?.material.dispose(); };
  return mesh;
}
