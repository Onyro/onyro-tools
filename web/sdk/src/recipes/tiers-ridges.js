// tiers-ridges.js: the BACKDROP tier, beyond the far cards. 2 to 4 layered ridgelines standing 1 to 6 km away: a few thousand triangles, no shadows, no depth. They are rings that follow the camera (nothing that far has parallax inside a play area), drawn right after the sky with the sky's own rules (no depth write, no fog, not tone-mapped: they are part of the sky pixels), so the terrain, the cards and everything else cover them. Each layer is lighter, bluer and closer to the haze colour than the one in front (aerial perspective), its foot dissolves into the haze, and the sun's side gets a soft rim in the sun's colour. Seeded per scene. backdrop in the scene version: { kind: 'mountains' | 'hills' | 'mesas' | 'downs' | 'none', distance: 1500, height: 480, layers: 3, seed? } (distance and height in metres of the nearest layer) const r = createRidges({ THREE, TSL }, {...backdrop, seed, fog }) fog = the object createHeightFog returns (fogC, sunC, sun, glow) scene.add(r.group); each frame r.follow(camera); r.set({ kind, distance, height, layers }) rebuilds (a dial) the page's snow: the hills whiten with the weather's cover, bare where a ridge is steep, the hedgerows across them and the trees on the crest dark
import { mulberry, clamp } from './util.js';
import { landSnowK, SNOW_LAND } from './terrain/land-snow.js';

export const BACKDROP_DEFAULT = { kind: 'hills', distance: 1500, height: 900, layers: 3 };
export function normalizeBackdrop(b, kind) {
  const x = b && typeof b === 'object' ? b : {}, k = ['mountains', 'hills', 'mesas', 'downs', 'none'].includes(x.kind) ? x.kind : (kind ?? BACKDROP_DEFAULT.kind);
  const c = x.cover && typeof x.cover === 'object' && x.cover.pasture ? x.cover : null;
  return { kind: k, distance: clamp(+x.distance || BACKDROP_DEFAULT.distance, 600, 12000), height: clamp(+x.height || BACKDROP_DEFAULT.height, 60, 6000), layers: Math.round(clamp(+x.layers || BACKDROP_DEFAULT.layers, 1, 4)), seed: x.seed, ...(c ? { cover: c } : {}) };
}
/** which kind a world suggests (the moor: soft hills and mesas; mountains; desert: mesas) */
export function backdropKindFor(words = '') { const w = String(words).toLowerCase(); return /desert|dune|canyon|mesa|arid/.test(w) ? 'mesas' : /alpine|mountain|snow|peak|himalaya|fjord/.test(w) ? 'mountains' : 'hills'; }

/** a periodic 1D value-noise fBm in 0..1 around the circle (period in whole cells, so it closes) */
function ridgeNoise(seed, octaves, base) {
  const rng = mulberry(seed), tabs = octaves.map((o, k) => { const n = Math.round(base * 2 ** k); return { n, v: Float32Array.from({ length: n }, () => rng()), amp: o }; });
  const sum = tabs.reduce((s, t) => s + t.amp, 0);
  return (u) => { let s = 0; for (const t of tabs) { const x = (u % 1 + 1) % 1 * t.n, i = Math.floor(x), f = x - i, w = f * f * (3 - 2 * f), a = t.v[i % t.n], b = t.v[(i + 1) % t.n]; s += t.amp * (a * (1 - w) + b * w); } return s / sum; };
}
function profile(kind, seed, layer) {
  const n = ridgeNoise(seed * 7 + layer * 131, kind === 'mountains' ? [1, 0.55, 0.3, 0.16] : kind === 'mesas' ? [1, 0.4, 0.15] : [1, 0.45, 0.2], kind === 'mountains' ? 3 : 4 + layer);
  const big = ridgeNoise(seed * 13 + layer * 17 + 5, [1, 0.5], 2);
  if (kind === 'downs') { const d = ridgeNoise(seed * 7 + layer * 131, [1, 0.5, 0.25, 0.12], 16 + 6 * layer), trees = ridgeNoise(seed * 3 + layer * 7 + 1, [1, 0.6, 0.3], 300), tk = layer === 0 ? 0.045 : 0.02;   // DOWNS: soft English hills, several swells across a view, hedgerow trees and woods on the skyline
    return (u) => 0.16 + 0.72 * Math.pow(d(u), 1.15) * (0.6 + 0.5 * big(u)) + tk * Math.pow(trees(u), 2.2) * 2.5; }
  return (u) => {
    const a = n(u), b = big(u);
    /* MOUNTAINS: the fBm sits near 0.5, so 1 - |2a - 1| was nearly 1 everywhere and the ridge a flat line; the noise is stretched to its full range first, then ridged, so there are peaks and saddles */
    if (kind === 'mountains') { const s = Math.min(1, Math.max(0, (a - 0.5) * 2.6 + 0.5)), r = 1 - Math.abs(2 * s - 1), pk = Math.pow(Math.max(r, s * 0.85), 1.6); return 0.06 + 0.92 * pk * (0.4 + 0.8 * b); }
    if (kind === 'mesas') { const t = Math.min(1, Math.max(0, a * 1.15)), st = Math.floor(t * 3) / 3, f = t * 3 - Math.floor(t * 3), top = st + (1 / 3) * Math.min(1, Math.pow(f, 0.25) * 0.5 + 0.5 * f * f * f); return 0.1 + 0.9 * top * (0.5 + 0.6 * b); }
    const plateau = Math.min(1, Math.max(0, (b - 0.55) * 6)) * 0.22;                                           // soft hills, and now and then a flat-topped one
    return 0.1 + 0.62 * Math.pow(a, 1.25) * (0.55 + 0.6 * b) + plateau;
  };
}

/** the skyline's profile 0..1 round the circle (u 0..1), for checks */
export const ridgeProfile = (kind, seed = 11, layer = 0) => profile(kind, seed, layer);
export function createRidges(ctx, o0 = {}) {
  const { THREE, TSL } = ctx, { uniform, float, vec3, vec4, mix, smoothstep, pow, dot, normalize, clamp: tclamp, attribute, positionWorld, cameraPosition } = TSL, group = new THREE.Group(); group.name = 'tier-backdrop';
  const R = 520, NS = 384, ridges = { group, opts: null, meshes: [], fog: o0.fog ?? ctx.fog ?? null, sky: o0.sky ?? ctx.sky ?? null };      // sky: the sky dome's uniforms (hor, top, fog) so a ridge takes the colour of the sky behind it
  const mat = (k, n, fog, kind) => {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false, transparent: false });
    const v = attribute('aV', 'float'), t = float(kind === 'downs' ? 0.12 + 0.5 * (n > 1 ? k / (n - 1) : 0.4) : 0.5 + 0.4 * (n > 1 ? k / (n - 1) : 0.4)), sk = ridges.sky, dir = normalize(positionWorld.sub(cameraPosition)), ey = tclamp(dir.y, 0, 1);
    const skyAt = sk ? mix(vec3(sk.hor), vec3(sk.top), pow(ey, 0.42)) : vec3(fog.fogC), haze = sk ? vec3(sk.fog) : vec3(fog.fogC), dark = skyAt.mul(vec3(0.8, 0.85, 0.94)), body = kind === 'downs' ? mix(vec3(0.07, 0.09, 0.065), haze, float(0.2 + 0.24 * k)) : mix(dark, skyAt, t);   // downs: far green land in the haze (a fifth of the haze for the nearest hills, more for each one behind), not the sky darkened      // the sky behind the ridge, darker and bluer for the near layer, nearly the sky for the far one
    const dh = normalize(vec3(positionWorld.x.sub(cameraPosition.x), 0, positionWorld.z.sub(cameraPosition.z)).add(vec3(1e-4, 0, 0))), sunH = normalize(vec3(fog.sun.x, 0, fog.sun.z).add(vec3(1e-4, 0, 0)));
    const sunSide = pow(tclamp(dot(dh, sunH), 0, 1), 3), crest = smoothstep(0.55, 1.0, v), lit = fog.sunC.mul(sunSide.mul(crest).mul(float(0.26).mul(float(1).sub(t.mul(0.5)))).mul(fog.glow.mul(0.5).add(0.5)));
    /* SNOW: the page's snow on the hills, through the same haze as the land (a layer behind takes more of it); hedgerows across the slopes (lines in bearing and height) and the crest's trees keep it off */
    const ang = TSL.atan(dh.z, dh.x), hn = TSL.mx_noise_float(vec3(ang.mul(14), v.mul(2.5), k * 3.1 + 0.7)).toVar(), row = (f, a) => float(1).sub(smoothstep(0.0, 0.07, TSL.abs(TSL.fract(ang.mul(f).add(v.mul(a)).add(hn.mul(0.4))).sub(0.5))));
    const shelter = TSL.max(TSL.max(row(19, 1.3), row(11, -2.1)).mul(float(1).sub(smoothstep(0.5, 0.8, v))).mul(kind === 'downs' ? 0.6 : 0.3), smoothstep(0.9, 0.98, v).mul(kind === 'downs' ? 0.9 : 0));
    const sk2 = landSnowK(ctx, { up: attribute('aUp', 'float'), n: tclamp(hn.mul(0.5).add(0.6), 0, 1), shelter }), snowC = mix(vec3(...SNOW_LAND).mul(0.8), haze, float(0.25 + 0.2 * k));
    /*
 * THE LAND'S COVER: backdrop.cover { pasture, pasture2, moor, fieldLine, walls } (kit/horizon.js fitHorizon's knobs, the far fells' own) turns the downs into walled
 * fields up the lower slopes and moor above: each field between the hedgerow lines its tone between the two pastures, the lines darker, the fields' top ragged; the colours are the land
 * through the photo's air, so they take less of the haze than the recipe's dark green did
 */
    const cov = ridges.opts?.cover, lin = (h) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
    let land = body;
    if (cov && kind === 'downs') {
      const fA = TSL.floor(ang.mul(19).add(v.mul(1.3)).add(hn.mul(0.4))), fB = TSL.floor(ang.mul(11).add(v.mul(-2.1)).add(hn.mul(0.4))), cell = fA.mul(0.371).add(fB.mul(0.713)).add(k * 1.7);
      const fieldC = mix(lin(cov.pasture), lin(cov.pasture2 || cov.pasture), smoothstep(0.25, 0.95, TSL.hash(cell))).mul(TSL.hash(cell.add(3.1)).mul(0.16).add(0.92)).mul(float(1).sub(TSL.max(row(19, 1.3), row(11, -2.1)).mul((cov.walls ?? 0.6) * 0.5)));
      const moorC = lin(cov.moor || cov.pasture).mul(mix(float(0.82), float(1.06), smoothstep(-0.4, 0.4, TSL.mx_noise_float(vec3(ang.mul(40), v.mul(6), k * 2.3 + 5.1)))));
      const inField = smoothstep(-0.02, 0.02, float(1).sub(v).sub(cov.fieldLine ?? 0.35).add(TSL.hash(cell.add(5.3)).sub(0.5).mul(0.12)));
      land = mix(mix(moorC, fieldC, inField), haze, float(0.1 + 0.2 * k));
    }
    const bodyS = mix(land, snowC, sk2);
    m.colorNode = vec4(mix(bodyS.add(lit), haze, float(1).sub(smoothstep(0.0, kind === 'downs' ? 0.22 : 0.55, v)).mul(kind === 'downs' ? 0.7 : 0.95)), 1);   // downs: the land runs on to the foot of the hills, only the last of it is lost in the haze                                // the foot dissolves into the haze
    return m;
  };
  function build(o) {
    for (const m of ridges.meshes) { m.geometry.dispose(); m.material.dispose(); group.remove(m); } ridges.meshes = []; ridges.opts = o; if (o.kind === 'none' || !ridges.fog) return;
    const fog = ridges.fog, seed = Math.floor((o.seed ?? 1) * 997) + 11;
    for (let k = 0; k < o.layers; k++) {
      const dist = o.distance * (1 + 1.45 * k), hgt = o.height * (1 + 0.55 * k), prof = profile(o.kind, seed, k), P = new Float32Array((NS + 1) * 2 * 3), V = new Float32Array((NS + 1) * 2), I = [];
      const UP = new Float32Array((NS + 1) * 2), arc = dist * Math.PI * 2 / NS;   /* how flat the hill is under each column (its skyline's slope): the snow lies on the gentle */
      for (let i = 0; i <= NS; i++) { const s = hgt * (prof((i + 1) / NS) - prof((i - 1) / NS)) / (2 * arc); UP[i * 2] = UP[i * 2 + 1] = 1 / Math.sqrt(1 + s * s); }
      for (let i = 0; i <= NS; i++) {
        const u = i / NS, a = u * Math.PI * 2, el = Math.atan(hgt * prof(u) / dist), yTop = R * Math.tan(el), x = Math.sin(a) * R, z = -Math.cos(a) * R;
        P.set([x, -R * 0.035, z], i * 6); P.set([x, yTop, z], i * 6 + 3); V[i * 2] = 0; V[i * 2 + 1] = 1;
      }
      for (let i = 0; i < NS; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; I.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aV', new THREE.BufferAttribute(V, 1)); g.setAttribute('aUp', new THREE.BufferAttribute(UP, 1)); g.setIndex(I);
      const m = new THREE.Mesh(g, mat(k, o.layers, fog, o.kind)); m.frustumCulled = false; m.renderOrder = -9 - (o.layers - k) * 0.01; m.name = 'tier-ridge-' + k;      // after the sky (-10), the farthest layer first
      ridges.meshes.push(m); group.add(m);
    }
  }
  ridges.set = (patch) => build(normalizeBackdrop({ ...ridges.opts, ...patch }, ridges.opts?.kind));
  ridges.follow = (camera) => { group.position.set(camera.position.x, camera.position.y, camera.position.z); };
  ridges.dispose = () => { for (const m of ridges.meshes) { m.geometry.dispose(); m.material.dispose(); } group.removeFromParent(); };
  build(normalizeBackdrop(o0));
  return ridges;
}
