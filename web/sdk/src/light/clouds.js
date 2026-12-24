// clouds.js: volumetric clouds for the physical sky. A layer of cloud between two shells round the Earth, raymarched through a tileable 3D noise texture (the IDEAS row "3D textures for volumes"), at half the screen's resolution, jittered each frame and folded into a history reprojected by view direction (the clouds are kilometres off: the camera's turn is all that moves them on screen), so a still view converges to a clean picture and a moving one stays cheap. The physical sky (real-sky.js) composites it behind everything; its colours are the sky's own uniforms (the photo's body, rim and glow through the camera chain), so one calibrate drives both. After Athenaion by Leon Lin (MIT, reference/oss/athenaion src/core/sky.js): the multiple-scattering octaves with a phase that flattens per octave, the powder term on edges seen away from the sun, the adaptive march (coarse through clear air, quarter steps inside cloud), the light march in doubling steps, the darker bases and the thinning far field; ported to TSL. And reference/oss/procedural-clouds-threejs (MIT): Perlin-Worley shape noise, coverage by remap. The cover by distance and the colours are fitted from the photo's sky crop (time-of-day.js readClouds and cloudVolume; cloudFitStep holds the render's cover and colours to the photo's). const vol = createVolumeClouds({ THREE, TSL, shared }) shared: the sky's uniforms { cuLit, cuShade, cuGlow, fog, sunDir, under } vol.texture the resolved clouds (vec4: premultiplied radiance, coverage) sampled at screenUV: sky = sky * (1 - a) + rgb vol.set(fit) { base, top, coverR [4], cover [4], tile, kind, litGain, shadeGain }; a member's knobs too (cloud-types.js: round, worley, stretch, anvil, sigmaK, erode, dark, rows, flat; wind in degrees) and layer1, a second member marched after the first in the same pass (cloud-types.js skyDraw writes both). reach (the light march's length: a thin layer's short), glow (a thin layer lit through by a low sun, gold toward it and pink away), fineK (the step inside cloud); a storm's towers billow and narrow with height, its anvil is the towers' tops swept downwind, and rain shafts hang from its base to the ground (its march starts at the camera) vol.render(renderer, camera) one march and resolve, once a frame before the frame that draws the sky (rig.js: the camera's render() runs it, so a page that draws with ph.cam.render() needs no hook of its own). vol.reset() drops the history. vol.measure(renderer, camera, n) -> ms a pass (GPU, waited). vol.setScale(s) the march's share of the resolution (rig.js gateClouds picks 0.5, 0.35 or 0.25 by the device, or none: the sky's slab layer) Round 8 shading: a soft knee on the forward lobe (rimCap: the rims stay the photo's gold), the glow under the bases fitted (glowGain), thicker bodies (sigma), the air's share halved. cloudFitStep(fit, photo, render) one step of holding the render's cloud to the photo's (readClouds of each): cover per knot by elevation, body and rim brightness. Pure. Cloud shadows: after ProceduralTerrains by ZyFou (MIT, reference/oss/ProceduralTerrains TerrainMaterial.js terrainCloudShadow: the cloud field sampled where the sun ray through a ground point meets the cloud layer, faded by radius and sun height; re-written, no code taken). Here it is a projected 2D map, not a march per pixel: each texel a ground point (y = 0) and the optical depth of every layer along the sun ray through it, from THE SAME density the march draws (member, cover by distance, wind), three heights a layer. vol.renderShadow(renderer, camera) once a frame (the camera's render() runs it), vol.shadowAt(positionNode) -> the factor on the sun's light (1 lit.. the cloud's transmittance), vol.shadowOn(bool, { strength, half }), vol.measureShadow(). cloudShadowContext(renderer, light, factorNode) puts the factor on one light for every material through renderer.contextNode (three's getShadow hook: a material that receives the light's shadow map takes it; no material is edited). The wind drifts the clouds and their shadows (fit.drift m/s, 6 by default; never under reduced motion; held while a still settles, so a still converges).

const D2R = Math.PI / 180, RE = 6.36e6, fin = (x) => typeof x === 'number' && Number.isFinite(x), num = (x, d) => (fin(x) ? x : d);   // a fit's value reaches a uniform only as a finite number
/** the march's constants, shared by the shader and its CPU twin (cloudTwin) so the route's fit sees what the page draws */
export const VOL = { sigma: 0.065, litGain: 1, shadeGain: 1, glowGain: 0.35, rimCap: 2.2, powder: 0.6, erode: 0.35, hazeL: 120000, maxD: 45000, steps: 40, drift: 6 };
/* a member's knobs at their defaults (cumulus as rounds 7 to 10 drew it): a fit without them draws as before */
export const KN = { worley: 0.4, stretch: 1, anvil: 0, sigmaK: 1, dark: 0, rows: 0, flat: 0.07, reach: 1, glow: 0, fineK: 0.25 };

// ---------------------------------------------------------------- the noise (CPU, once: about half a second for 64^3)
const hashU = (x, y, z, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(s, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
function worley(N, f, seed) {
  const P = new Float32Array(f * f * f * 3); for (let i = 0; i < f * f * f; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = hashU(i, k, seed, 7);
  const out = new Float32Array(N * N * N), s = f / N;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const qx = (x + 0.5) * s, qy = (y + 0.5) * s, qz = (z + 0.5) * s, cx = Math.floor(qx), cy = Math.floor(qy), cz = Math.floor(qz); let m = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = cx + dx, Y = cy + dy, Z = cz + dz, j = ((((Z % f) + f) % f) * f + (((Y % f) + f) % f)) * f + (((X % f) + f) % f);
      const ex = X + P[j * 3] - qx, ey = Y + P[j * 3 + 1] - qy, ez = Z + P[j * 3 + 2] - qz, d = ex * ex + ey * ey + ez * ez; if (d < m) m = d;
    }
    out[(z * N + y) * N + x] = 1 - Math.min(1, Math.sqrt(m));
  }
  return out;
}
function perlin(N, f, seed) {
  const G = new Float32Array(f * f * f * 3); for (let i = 0; i < f * f * f; i++) { const u = hashU(i, 1, seed, 3) * 2 - 1, a = hashU(i, 2, seed, 3) * Math.PI * 2, r = Math.sqrt(1 - u * u); G[i * 3] = r * Math.cos(a); G[i * 3 + 1] = r * Math.sin(a); G[i * 3 + 2] = u; }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), out = new Float32Array(N * N * N), s = f / N;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const qx = (x + 0.5) * s, qy = (y + 0.5) * s, qz = (z + 0.5) * s, cx = Math.floor(qx), cy = Math.floor(qy), cz = Math.floor(qz), fx = qx - cx, fy = qy - cy, fz = qz - cz; let v = 0;
    for (let k = 0; k < 8; k++) { const dx = k & 1, dy = (k >> 1) & 1, dz = k >> 2, j = ((((cz + dz) % f) * f + ((cy + dy) % f)) * f + ((cx + dx) % f));
      const g = G[j * 3] * (fx - dx) + G[j * 3 + 1] * (fy - dy) + G[j * 3 + 2] * (fz - dz); v += g * (dx ? fade(fx) : 1 - fade(fx)) * (dy ? fade(fy) : 1 - fade(fy)) * (dz ? fade(fz) : 1 - fade(fz)); }
    out[(z * N + y) * N + x] = v;
  }
  return out;
}
const stretch = (a) => { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } const k = 1 / Math.max(1e-6, hi - lo); for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k; return a; };
/** the noise's texels (RGBA bytes, N^3), made once per page and shared by the GPU texture and the CPU twin (cloudTwin) */
export function cloudNoiseData(N = 64) {
  const C = (globalThis[Symbol.for('lens.cloudNoiseData')] ??= new Map()); if (C.has(N)) return C.get(N);
  const W = [4, 8, 16, 32].map((f, i) => worley(N, f, 11 + i)), P = [4, 8, 16].map((f, i) => perlin(N, f, 31 + i));
  const n = N * N * N, pf = new Float32Array(n), w4 = new Float32Array(n), w8 = new Float32Array(n), w16 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pf[i] = P[0][i] * 0.57 + P[1][i] * 0.29 + P[2][i] * 0.14;
    w4[i] = W[0][i] * 0.625 + W[1][i] * 0.25 + W[2][i] * 0.125; w8[i] = W[1][i] * 0.625 + W[2][i] * 0.25 + W[3][i] * 0.125; w16[i] = W[2][i] * 0.7 + W[3][i] * 0.3;
  }
  stretch(pf); stretch(w4); stretch(w8); stretch(w16);
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const pw = Math.min(1, Math.max(0, (pf[i] - (w4[i] - 1)) / (2 - w4[i])));   // Perlin-Worley: billowy Perlin cut by the cells (remap(perlin, worley - 1, 1, 0, 1))
    data[i * 4] = pw * 255; data[i * 4 + 1] = w4[i] * 255; data[i * 4 + 2] = w8[i] * 255; data[i * 4 + 3] = w16[i] * 255;
  }
  const r = stretch(Float32Array.from({ length: n }, (_, i) => data[i * 4])); for (let i = 0; i < n; i++) data[i * 4] = r[i] * 255;
  C.set(N, data); return data;
}

// ---------------------------------------------------------------- the volume
/*
 * ProceduralTerrains and tidewater, all MIT, and Nubis, Hillaire, Wrenninge as methods): the cumulus engine as this function's member 'cumulus', behind the same interface, so the
 * sky, the rig, the gate and the shadows take it unchanged. Towers per jittered cell merged into banks, cauliflower lobes over rotated octaves, a 2x2 checkerboard march with
 * history, a still view marching every other frame, its own 256 cloud-shadow map inside render().
 * our shadowOn(strength) scales its shadow; settle/live/renderShadow are its own business (no-ops here).
 */
import * as CUMULUS from './clouds-cumulus.js';
function cumulusAdapter({ THREE, TSL, shared, scale }) {
  const K = CUMULUS.createVolumeClouds({ THREE, TSL, shared, scale }), { texture, screenUV, uniform, float, mix, smoothstep } = TSL;
  const SHU = { k: uniform(0) }, outN = texture(K.texture, screenUV); let on = false, sc = scale, drift = VOL.drift, bearing = 0;
  const windOf = () => [Math.cos(bearing * D2R) * drift, Math.sin(bearing * D2R) * drift];
  const vol = {
    kind: 'cumulus', engine: K, uniforms: { coverR: K.uniforms.coverR, coverV: K.uniforms.cover, base: K.uniforms.base }, texture: outN, get active() { return on; }, noiseMs: K.info?.noiseMs ?? null,
    on(v) { on = !!v; K.on(on); return vol; }, setScale(s) { sc = s; K.setScale(s); return vol; }, get scale() { return sc; },
    set(f = {}) { const g = { ...f }; if (fin(f.wind)) bearing = f.wind; if (fin(f.drift)) drift = f.drift; g.wind = windOf(); g.sigmaK = num(f.sigmaK, 1); delete g.sigma; if (Array.isArray(f.cover)) g.cover = f.cover.map((c) => c * 0.75); else if (fin(f.cover)) g.cover = f.cover * 0.75; K.set(g); return vol; },
    reset() { K.reset(); }, render(renderer, camera) { if (on) K.render(renderer, camera); },
    bindShadow(slot) { K.bindShadow?.(slot); return vol; },   /* carpet-blink: the engine's (clouds-cumulus.js) */
    async measure(renderer, camera, n = 20) { if (!on) return null; return K.measure(renderer, camera, n); },
    get size() { return [0, 0]; },
    shadowOn(v, { strength = 1 } = {}) { SHU.k.value = v ? strength : 0; return vol; }, get shadowActive() { return SHU.k.value > 0; }, shadowUniforms: SHU, shadowTexture: K.shadowTexture,
    shadowAt: (p) => mix(float(1), K.shadowAt(p), SHU.k.mul(smoothstep(0.035, 0.14, shared.sunDir?.y ?? float(1)))),
    renderShadow() {}, async measureShadow() { return 0; }, settle() {}, live() {},
    dispose() { K.dispose(); },
  };
  return vol;
}

/* the volume clouds: the cumulus engine (clouds-cumulus.js) behind the sky's interface. kind is ignored, a saved scene that says ours draws cumulus */
export function createVolumeClouds({ THREE, TSL, shared, scale = 0.5 }) { return cumulusAdapter({ THREE, TSL, shared, scale }); }

/*
 * A factor on one light for every material the renderer draws: three's getShadow context hook (r186 AnalyticLightNode.setupShadow asks
 * renderer.contextNode for it) multiplies the light's shadowed colour by `factor` (a node; positionWorld is the fragment's). A light added before any material was built and one
 * that was not are treated alike. Only where the light casts shadows
 * and the object receives them. Every material compiles once more (the context is in the render object's cache key). -> { dispose() } puts the renderer's context back
 */
/*
 * A CLOUD SHADOW SLOT MADE AT LOAD. The cloud layer arrives after an async import, so its getShadow hook used to
 * join the renderer's context late: a new context node, a new key for every drawn material, every carpet rebuilt at once. The slot is made with the rig (at load): its node samples a uniform texture
 * node (a 1 x 1 half-float placeholder, value 1, linear like the map, until a layer binds its shadow map: vol.bindShadow(slot)) at the map's centre and extent (uniforms the layer writes): the same
 * expression as the engine's own shadowAt; slot.up is the sun height the rig's fade reads (the engine writes it by value each frame). slot.at(positionWorldNode) -> TSL float
 */
export function cloudShadowSlot(THREE, TSL) {
  const { texture, uniform, float, select } = TSL, ph = new THREE.DataTexture(new Uint16Array([0x3c00, 0x3c00, 0x3c00, 0x3c00]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  ph.minFilter = THREE.LinearFilter; ph.magFilter = THREE.LinearFilter; ph.wrapS = ph.wrapT = THREE.ClampToEdgeWrapping; ph.generateMipmaps = false; ph.needsUpdate = true;   /* the map's own filtering (a RenderTarget texture: linear, clamped, no mips), so the program is the filtered sampled path */
  const S = { placeholder: ph, tex: texture(ph), centre: uniform(new THREE.Vector2()), extent: uniform(40000), up: uniform(1), unbound() { S.tex.value = ph; } };
  S.at = (posW) => { const uvS = posW.xz.sub(S.centre).div(S.extent).add(0.5), inside = uvS.x.greaterThan(0).and(uvS.x.lessThan(1)).and(uvS.y.greaterThan(0)).and(uvS.y.lessThan(1)); return select(inside, S.tex.sample(uvS).r, float(1)); };   /* sample() keeps the slot node as its reference: a value swap reaches it. The engine's raw shadowAt (clouds-cumulus.js), on the slot's texture; the strength and the low-sun fade stay the rig's (shK, up) */
  return S;
}
export function cloudShadowContext(renderer, light, factor) {
  const prev = renderer.contextNode, prevGet = prev.getFlowContextData?.().getShadow ?? null;
  const getShadow = (node, builder) => { const c = prevGet ? prevGet(node, builder) : node.shadowColorNode; return node.light === light ? c.mul(factor) : c; };
  const mine = new prev.constructor(null, { ...prev.getFlowContextData(), getShadow }); renderer.contextNode = mine;
  return { node: mine, dispose() { if (renderer.contextNode === mine) renderer.contextNode = prev; } };
}

/*
 * One step of holding the render's cloud to the photo's: photo and render are readClouds of each (by elevation: the two cameras differ). A ray at elevation e crosses
 * the layer from r = base / tan e to top / tan e;
 * only the knot at the base's distance, so the deck at 22 degrees stayed solid through the knots behind it). Colours: a body warmer than the photo's comes down through the glow under the
 * bases first (glowGain: render 4's warmth was that glow, not the sun), then the sun's gain; once the hue holds, the bodies' and rims' brightness (linear luminance of the shade and lit
 * colours) move the ambient and sun gains. Damped; returns the next fit and what it compared.
 */
export function cloudFitStep(fit, photo, render) {
  const o = { ...fit, cover: [...fit.cover], litGain: fit.litGain ?? 1, shadeGain: fit.shadeGain ?? 1, glowGain: fit.glowGain ?? 0.35 }, cmp = [];
  if (!photo?.bands?.length || !render?.bands?.length) return { fit: o, cmp };
  const at = (B, el) => { const S = [...B].sort((p, q) => p.el - q.el); if (el < S[0].el - 1 || el > S.at(-1).el + 1) return null; for (let i = 1; i < S.length; i++) if (el <= S[i].el) return S[i - 1].cover + (S[i].cover - S[i - 1].cover) * Math.min(1, Math.max(0, (el - S[i - 1].el) / Math.max(0.01, S[i].el - S[i - 1].el))); return S.at(-1).cover; };
  // each knot's share of the cover at distance r, as the shader's coverAt mixes them (linear between knots, held past the ends)
  const K = o.coverR, n = K.length, top = o.top ?? o.base + 1100;
  const share = (i, r) => { if (r <= K[0]) return i === 0 ? 1 : 0; if (r >= K[n - 1]) return i === n - 1 ? 1 : 0; for (let j = 1; j < n; j++) if (r <= K[j]) { const t = (r - K[j - 1]) / Math.max(1, K[j] - K[j - 1]); return i === j - 1 ? 1 - t : i === j ? t : 0; } return 0; };
  const lw = K.map(() => 0), lr = K.map(() => 0);
  for (const b of render.bands) {
    const want = at(photo.bands, b.el); if (want == null || b.el < 0.5) continue;
    const ratio = Math.log(Math.min(1.6, Math.max(0.5, (want + 0.04) / (b.cover + 0.04)))), tn = Math.tan(b.el * D2R), r0 = o.base / tn, r1 = top / tn;
    for (let s = 0; s < 8; s++) { const r = r0 + ((r1 - r0) * (s + 0.5)) / 8, wpt = 1 - 0.6 * ((s + 0.5) / 8); for (let i = 0; i < n; i++) { const w = share(i, r) * wpt; lw[i] += w; lr[i] += w * ratio; } }
    cmp.push({ el: Math.round(b.el * 10) / 10, want: Math.round(want * 100) / 100, got: Math.round(b.cover * 100) / 100 });
  }
  const wMax = Math.max(1e-6, ...lw);
  o.cover = o.cover.map((c, i) => {
    if (lw[i] <= 0) return c;
    const step = Math.min(Math.log(1.3), Math.max(Math.log(0.75), (0.5 * lr[i]) / lw[i])) * Math.min(1, lw[i] / (0.35 * wMax));   // a knot the rays barely cross moves less
    return Math.round(Math.min(0.98, Math.max(0.02, c * Math.exp(step))) * 1000) / 1000;
  });
  const lin = (c) => c && 0.2126 * Math.pow(c[0], 2.2) + 0.7152 * Math.pow(c[1], 2.2) + 0.0722 * Math.pow(c[2], 2.2);
  const k = (a, b, lo, hi, v, p) => (a && b ? Math.min(hi, Math.max(lo, v * Math.min(1.6, Math.max(0.6, Math.pow(lin(a) / Math.max(0.002, lin(b)), p))))) : v);
  const warm = (c) => (c ? c[0] - c[2] : 0), excess = warm(render.shade) - warm(photo.shade), R3 = (v) => Math.round(v * 1000) / 1000;
  // (the software check: the glow alone went to its floor and the bodies stayed warm, so the sun's share comes down with it, by half as much)
  if (excess > 0.04) { const f = Math.min(0.8, Math.max(0.3, 1 - excess * 3)); o.glowGain = R3(Math.max(0.02, o.glowGain * f)); o.litGain = R3(Math.max(0.1, o.litGain * Math.sqrt(f))); }
  else { o.shadeGain = R3(k(photo.shade, render.shade, 0.3, 3, o.shadeGain, 0.9)); o.litGain = R3(k(photo.lit, render.lit, 0.1, 6, o.litGain, 0.9)); }
  return { fit: o, cmp };
}

/*
 * the route drew the photo's cover knots as read, never held to the photo, and a band read clear at the sun's
 * height cut a ring through the deck). The volume as the page draws it, on the CPU, from the same noise, density, cover, march and light (VOL), through a level camera at the origin
 * looking down -z (the photo's: vfov, hfov, horizon), so the route's fit can hold the clouds to the photo where it reads the photo, with no GPU (time-of-day.js fitCloudVolume).
 * sun { azimuth (0 ahead, 90 right), elevation }; colours (sRGB, taken as linear through the camera chain, which the sky's calibrate inverts): { lit, shade, glow, fog } and behind(el),
 * the clear sky at that elevation. offset: the camera's place over the noise (metres). Marches only where mask is set (w x h).
 * Returns { rgb (Uint8, 3 channels, the cloud over the clear sky), cloud (Uint8: 1 where the cloud's alpha is over a half), alpha (Float32) }.
 */
export function cloudTwin(fit, { w, h, mask = null, camera = {}, sun = {}, colours = {}, offset = [0, 0] } = {}) {
  const N = 64, D = cloudNoiseData(N), V = { ...VOL }; for (const [k, v] of Object.entries(fit ?? {})) if (v != null) V[k] = v;
  const base = V.base ?? 1300, thick = Math.max(100, (V.top ?? base + 700) - base), tile = V.tile ?? 3000, round = V.round ?? (/strat/.test(V.kind ?? '') ? 0.55 : 0.3);
  const Kn = { ...KN }; for (const k of Object.keys(KN)) Kn[k] = num(V[k], KN[k]); const wa = V.wind == null ? [1, 0] : [Math.cos(V.wind * D2R), Math.sin(V.wind * D2R)];   // the member's knobs, as the shader
  const K = V.coverR ?? [3000, 5000, 8000, 14000], C = V.cover ?? [0.5, 0.5, 0.5, 0.5], steps = V.steps;
  const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { const t = cl((x - a) / (b - a || 1e-6)); return t * t * (3 - 2 * t); }, mixN = (a, b, t) => a + (b - a) * t;
  const smp = new Float64Array(4), m = (a) => ((a % N) + N) % N;
  const tex = (u, v, s) => {
    const x = u * N - 0.5, y = v * N - 0.5, z = s * N - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0;
    const X = [m(x0), m(x0 + 1)], Y = [m(y0) * N, m(y0 + 1) * N], Z = [m(z0) * N * N, m(z0 + 1) * N * N]; smp[0] = smp[1] = smp[2] = smp[3] = 0;
    for (let k = 0; k < 8; k++) { const dx = k & 1, dy = (k >> 1) & 1, dz = k >> 2, wt = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz), i = (Z[dz] + Y[dy] + X[dx]) * 4;
      smp[0] += wt * D[i]; smp[1] += wt * D[i + 1]; smp[2] += wt * D[i + 2]; smp[3] += wt * D[i + 3]; }
    smp[0] /= 255; smp[1] /= 255; smp[2] /= 255; smp[3] /= 255;
  };
  const coverAt = (r) => { let c = mixN(C[0], C[1], cl((r - K[0]) / Math.max(1, K[1] - K[0]))); c = mixN(c, C[2], cl((r - K[1]) / Math.max(1, K[2] - K[1]))); return mixN(c, C[3], cl((r - K[2]) / Math.max(1, K[3] - K[2]))); };
  const density = (px, pz, hf, r, fine) => {
    const qx = (px * wa[0] + pz * wa[1]) / Kn.stretch, qz = -px * wa[1] + pz * wa[0]; const cIn = coverAt(r), cellK = (cIn - 0.4) * 0.6, cellAt = (x, z) => (tex(x / (tile * 14), z / (tile * 14), 0.53), smp[0] + cellK);
    if (Kn.anvil > 0 && hf <= 0 && hf > -base / thick) {   // rain under the towers, as the shader
      const core = ss(0.6, 0.76, cellAt(qx, qz)); if (!(core > 0)) return 0;
      tex((qx + hf * thick * 0.4) / (tile * 0.3), 0.13, qz / (tile * 0.3)); return Kn.anvil * core * ss(0.3, 0.7, smp[1]) * 0.03;
    }
    if (!(hf > 0 && hf < 1)) return 0;
    tex(qx / (tile * 9), qz / (tile * 9), 0.31); const w1r = smp[0], w1g = smp[1]; tex(qx / (tile * 2.2) + 0.37, qz / (tile * 2.2) + 0.37, 0.73); const w2g = smp[1], w2b = smp[2];
    let tower = ss(0.55, 0.75, w1r) * Kn.anvil;
    if (Kn.anvil > 0) { const s = tile * 1.7; tex(qx / s + 0.21, qz / s + 0.21, (hf * thick) / s + 0.5); const wt = smp[0]; tower = ss(0.6, 0.72, cellAt(qx, qz) + (wt - 0.5) * 0.32 - ss(0.2, 0.75, hf) * 0.08) * Kn.anvil; }
    const rowsK = mixN(1, (1 - 2 * Math.abs((((qx / (tile * 0.55) + w2b * 0.6 + w1g * 2) % 1) + 1) % 1 - 0.5)) * 0.85 + 0.15, Kn.rows * ss(15000, 5000, r));
    const cov = cl(mixN(cIn, 0.95, tower) + (w1r - 0.5) * 0.35 + (w2g - 0.5) * 0.25) * rowsK, top = mixN(Math.min(1, Math.max(0.3, 0.45 + w2b * 0.55)) * (1 - Kn.anvil * 0.75), 1, tower), grad = ss(0, Kn.flat, hf) * ss(top, top * round, hf);
    tex(qx / tile, (hf * thick * 1.3) / tile, qz / tile); const fbm = smp[1] * 0.625 + smp[2] * 0.25 + smp[3] * 0.125, shape = mixN(smp[0], fbm, Kn.worley);
    let b = cl((shape * grad - (1 - cov)) / Math.max(cov, 0.02)) * cov;
    if (fine && b > 0) { const s = tile * 0.18; tex(qx / s, (hf * thick) / s, qz / s); const df = smp[1] * 0.625 + smp[2] * 0.25 + smp[3] * 0.125, mm = mixN(df, 1 - df, cl(hf * 5)) * V.erode; b = cl((b - mm) / Math.max(1 - mm, 0.05)); }
    if (Kn.anvil > 0 && hf > 0.7) {
      let sw = 0; for (let k = 0; k < 4; k++) { sw = Math.max(sw, ss(0.62, 0.74, cellAt(qx - tile * 2.6 * k, qz)) * (1 - 0.2 * k)); }
      tex(qx / (tile * 6) + 0.6, qz / (tile * 0.7) + 0.6, hf * 2.5 + 0.6); const swc = sw + (smp[1] - 0.5) * 0.35, bot = mixN(0.88, 0.78, sw);
      b = Math.max(b, Kn.anvil * ss(bot, bot + 0.06, hf) * (1 - ss(0.95, 0.99, hf)) * ss(0.05, 0.3, swc) * 0.9);
    }
    return b;
  };
  const se = (sun.elevation ?? 10) * D2R, sa = (sun.azimuth ?? 0) * D2R, SD = [Math.sin(sa) * Math.cos(se), Math.sin(se), -Math.cos(sa) * Math.cos(se)];
  const sunOD = (px, pz, alt, r) => { let od = 0, t = 0, ds = 35 * Kn.reach; for (let i = 0; i < (Kn.reach < 0.99 ? 4 : 6); i++) { const tt = t + ds * 0.5, a = alt + SD[1] * tt; od += density(px + SD[0] * tt, pz + SD[2] * tt, (a - base) / thick, r, i < 2) * ds; t += ds; ds *= 2.1; } return od * V.sigma * Kn.sigmaK; };
  const hgp = (mu, g) => (1 - g * g) / (Math.pow(Math.max(1 + g * g - 2 * g * mu, 1e-4), 1.5) * 12.5663706);
  const L = (c, d) => (c ?? d).slice(0, 3).map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  const cuLit = L(colours.lit, [1, 0.8, 0.6]), cuShade = L(colours.shade, [0.4, 0.4, 0.45]), cuGlow = L(colours.glow, [1, 0.7, 0.4]), fog = L(colours.fog, [0.7, 0.7, 0.7]), under = ss(25, 5, sun.elevation ?? 10);
  const vf = (camera.vfov ?? 46) * D2R, hfv = (camera.hfov ?? 2 * Math.atan(Math.tan(vf / 2) * (w / h)) / D2R) * D2R, hz = camera.horizon ?? 0.5, tx = Math.tan(hfv / 2) * 2, ty = Math.tan(vf / 2) * 2;
  const rgb = new Uint8Array(w * h * 3), cloud = new Uint8Array(w * h), alpha = new Float32Array(w * h), enc = (v) => Math.round(255 * cl(v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  const shellT = (b, hh) => { const c = hh * (hh + 2 * RE); return c / (b + Math.sqrt(b * b + c)); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (mask && !mask[i]) continue;
    let dx = ((x + 0.5) / w - 0.5) * tx, dy = (hz - (y + 0.5) / h) * ty, dz = -1; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
    const el = Math.asin(dy) / D2R, bk = L(colours.behind?.(el), colours.fog ?? [0.7, 0.7, 0.7]); let T = 1; const sc = [0, 0, 0];
    const b0 = dy * RE, maxD = V.maxD * Math.max(base / 1500, 1), tIn = Kn.anvil > 0 ? 0 : shellT(b0, base), tOut = Math.min(shellT(b0, base + thick), maxD);
    if (dy > -0.02 && tIn < tOut) {
      const mu = dx * SD[0] + dy * SD[1] + dz * SD[2], dt = (tOut - tIn) / steps, fr = (v) => v - Math.floor(v), jit = fr(fr(x * 0.06711056 + y * 0.00583715) * 52.9829189);
      const hl = Math.hypot(dx, dz), toSun = Math.max(((dx + 1e-4) * (SD[0] + 1e-4) + dz * SD[2]) / (Math.hypot(dx + 1e-4, dz) * Math.hypot(SD[0] + 1e-4, SD[2]) || 1e-4), 0);
      const gU = cuGlow.map((v) => v * under * Math.pow(toSun, 3)), thin = Kn.glow * under, lum3 = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      const warmC = [0, 1, 2].map((c) => cuGlow[c] * mixN([1, 0.75, 0.95][c], 1, toSun)), warmL = Math.max(1e-4, lum3(warmC));
      const ph = [0, 1, 2, 3].map((k) => mixN(mixN(hgp(mu, 0.82 * 0.55 ** k), hgp(mu, -0.28 * 0.55 ** k), 0.28), 0.0795775, k * 0.3) / 0.0795775);
      let t = tIn + dt * jit, fine = false, zeros = 0;
      for (let it = 0; it < steps * 3; it++) {
        if (T < 0.012 || t > tOut) break;
        const alt = t * dy + (t * t) / (2 * RE), hf = (alt - base) / thick, r = t * hl, px = offset[0] + dx * t, pz = offset[1] + dz * t;
        const den = density(px, pz, hf, r, fine && t < 16000) * mixN(1, 0.35, ss(9000, 38000, t)) * (base > 1600 ? ss(maxD, maxD * 0.6, t) : 1);
        if (!fine) { if (den > 0) { fine = true; zeros = 0; t = Math.max(tIn, t - dt * (1 - Kn.fineK)); } else t += dt; continue; }
        const st = dt * Kn.fineK;
        if (den < 0.003) { zeros++; if (zeros > 2 / Kn.fineK) fine = false; }
        else {
          zeros = 0;
          const od = sunOD(px, pz, alt, r), sunL = ph[0] * Math.exp(-od) + ph[1] * 0.5 * Math.exp(-0.4 * od) + ph[2] * 0.25 * Math.exp(-0.16 * od) + ph[3] * 0.125 * Math.exp(-0.064 * od);
          const powder = 1 - Math.exp(-12 * den), k0 = sunL * mixN(1, powder, V.powder * cl(0.6 - 0.6 * mu)), sunK = k0 / (k0 / V.rimCap + 1);
          const ao = mixN(0.55 * (1 - Kn.dark * 0.6), 1, ss(0, 0.7, hf)), hk = mixN(0.8, 1.25, Math.pow(cl(hf), 0.6)) * ao * V.shadeGain, gk = (1 - ss(0, 0.3, hf)) * V.glowGain * 0.15, fa = 1 - Math.exp(-t / V.hazeL);
          const Ts = Math.exp(-den * V.sigma * Kn.sigmaK * st), wgt = T * (1 - Ts);
          const amb = [0, 1, 2].map((c) => cuShade[c] * hk + gU[c] * gk), aL = lum3(amb), tS = thin * Math.exp(-0.15 * od) * mixN(0.45, 1.1, toSun);
          for (let c = 0; c < 3; c++) sc[c] += mixN(cuLit[c] * V.litGain * sunK + mixN(amb[c], (warmC[c] * aL) / warmL, thin * 0.75) + cuLit[c] * V.litGain * tS, fog[c], fa) * wgt;
          T *= Ts;
        }
        t += st;
      }
    }
    alpha[i] = 1 - T; cloud[i] = 1 - T > 0.5 ? 1 : 0;
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = enc(sc[c] + T * bk[c]);
  }
  return { rgb, cloud, alpha, w, h };
}
