// people.js: createPeople, the one entry point. walking, sitting, talking, browsing, cycling; dressed by place, season, era and weather; drawn in three levels of detail; lit by the host's sun and sky. three.js 0.187.0, WebGPU renderer, TSL. No assets: bodies, clothes and motion are all built in code (bodies.js). const people = createPeople({ THREE, TSL, renderer, walkable, seats, place, time, weather, spots, rides, area, heightAt, sunlight, knobs, seed, reducedMotion }); scene.add(people.group); // keep it at the origin: shaders place people in world space people.update(dt, camera); // every frame, before render people.set({ density: 1.4, place: { region: 'japanese' }, time: 20, weather: { rain: 0.6 }, sun: { dir, colour, sky, ground, haze } }); people.setAttributes(id, { tint: [1, 0.8, 0.8], wetness: 0.6, snow: 0, seed, attention: 2, lod: null }); // one person people.getAttributes(id); // { id, P, v, orient, pscale, seed, age, tint, wetness, snow, attention, lod, inView,... } await people.measure(30); // GPU ms by ablation (all, and per part), CPU ms, counts people.dispose();
import { revOf } from '../../speed/depth-mode.js';
import * as Bd from './bodies.js';
import { knobs as knobDefs, defaults, presets, autoName, regionDress, eraDress, COLOURS, SKIN, HAIR, pickW, pick, seasonOf, hourOf } from './people-presets.js';
import { createCrowd } from './crowd.js';
import { resolveAttr } from '../../attrs/registry.js';
import { mulberry32Raw } from '../../attrs/noise.js';
export { knobDefs as knobs, presets, autoName };

const { B, LAYER: LY, REGION: RG, CLIP, CLIPS, NB, KP, rowOf, TEMPLATES } = Bd;
const TAU = Math.PI * 2;
// The person instance row: 32 floats (iA..iH), one per person drawn, interleaved in each pool. Written by writeRow() below every frame; read by personMaterial (face, near, mid pools), cardMaterial (far) and shadowMaterial. Names in [ ] are the standard attribute names; "new" marks fields with no standard name. Full table: ATTRIBUTES.md. iA.xyz [P] root on the ground between the feet, world m; written from agent x, y, z (crowd.js) iA.w [orient] heading as a yaw angle about +Y, rad, 0 faces +Z (any value; wraps) iB.x clipRow new: first animTex row of the current clip for this body template (integer, rowOf) iB.y clipFrames new: frames in the current clip (integer, 1..) iB.z phase new: position in the current clip's cycle, 0..1 (advances by distance walked for walks) iB.w blend new: weight of the previous clip (iC) in the crossfade, 0..1 (0 = only the current clip) iC.xyz prevClipRow, prevClipFrames, prevPhase: the same three for the previous clip (the one fading out) iC.w [pscale] uniform body scale = height / template height, about 0.85..1.2 iD.x girth new: body width multiplier, 0.86..1.45 (1 = the template) iD.y headYaw new: head turn relative to the body, rad, -1.1..1.1 (sprung, headStep) iD.z headPitch new: head nod, rad, -0.6..0.6, plus 4 x head tilt steps (-8..8, 0.025 rad each) iD.w face new: 24-bit face state (gaze, blink, mouth, smile, brows, lids; see faceState); cyclists: lean, rad iE.x [Cd] top 24-bit packed sRGB (r * 65536 + g * 256 + b); iE.y bottom, iE.z skin, iE.w hair (same packing) iF.x [Cd] shoes iF.y coat, iF.z extra (scarf, hat, bag; the umbrella's colour while one is open), same packing iF.w layers new: bitmask of the clothing, hair and prop layers shown (bits 0..19 = bodies.js LAYER), integer < 2^20 iG.x dress new: sleeve length index (0..3) + 4 x leg length index (0..3) + 16 x swing x (6 bits) + 1024 x swing z (6 bits) + 65536 x swing y (4 bits); swing = the CPU spring's offset of hems, long hair and bags (m) iG.y footLockL new: yaw that keeps the planted left foot on its world heading while the body turns, rad, about -0.6..0.6 iG.z style new: template (2 bits) + tights (bit 2) + hooded coat (bit 3) + cyclist (bit 4) + 32 x sunlight (0..31) iG.w footLockR new: the same for the right foot, rad iH.x [tint] per-person multiplier on clothing colours (top, bottom, shoes, coat, extra; not skin, hair or eyes): 24-bit packed, each byte / 128, so 0..1.99 per channel; 128,128,128 = no change (the default) iH.y [wetness] 0..1: darkens clothes and hair (0 = dry, the default; the host sets it, e.g. from its weather) iH.z [snow] 0..1: snow settled on upward-facing clothes and hair (0 = none, the default) iH.w [seed] the person's own random number, 0..1 (agent seed); for host shaders, not read by ours
const ROW = 32; /* floats per person instance: iA..iH */
const KPI = Object.fromEntries(KP.map((k, i) => [k, i]));

// mulberry32 (public domain)
function rngOf(seed) { let s = seed >>> 0; return mulberry32Raw(s); }
const gauss = rng => { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

export function createPeople(opts) {
  const { THREE, TSL, renderer, walkable, seats = [], spots = [], rides = [], heightAt = () => 0, sunlight = null } = opts;
  const area = opts.area || { x: 0, z: 0, size: 160 };
  let rnd = rngOf(opts.seed ?? 7); const rng = () => rnd(); /* reseed() restarts it (reproducible tests) */
  const K = { ...defaults, ...(opts.knobs || {}) };
  if (opts.reducedMotion) K.motion = Math.min(K.motion, 0.08);
  let place = { region: 'neutral', kind: 'square', season: 'summer', era: 'modern', ...(typeof opts.place === 'string' ? presets[opts.place]?.place : opts.place) };
  let hour = hourOf(opts.time ?? 12), weatherIn = opts.weather || null;
  const wx = () => {
    const w = weatherIn; if (!w) return { rain: 0, snow: 0, temp: null };
    /* our weather (sdk/src/weather createWeather): its eased state w.s; snow on the ground means cold, so winter dress */
    if (w.s && typeof w.s.rain === 'number') return { rain: w.s.rain, snow: w.s.snow, temp: w.temperature ?? (w.s.snow > 0.1 ? 0 : null) };
    const k = w.knobs || w; return { rain: +(k.rain ?? 0) || 0, snow: +(k.snow || 0), temp: k.temperature ?? k.temp ?? null };
  };

  // ---------------------------------------------------------------- uniforms (light and look)
  const { uniform } = TSL;
  const U = {
    sunDir: uniform(new THREE.Vector3(0.45, 0.75, 0.35).normalize()), sunColor: uniform(new THREE.Color(2.6, 2.42, 2.15)),
    skyColor: uniform(new THREE.Color(0.42, 0.55, 0.8)), groundColor: uniform(new THREE.Color(0.2, 0.18, 0.15)),
    hazeColor: uniform(new THREE.Color(0.7, 0.78, 0.88)), hazeDensity: uniform(0.0016),
    rim: uniform(K.rim), pastel: uniform(K.pastel), glow: uniform(K.glow), colour: uniform(K.colour),
    tintA: uniform(new THREE.Color(1.0, 0.74, 0.9)), tintB: uniform(new THREE.Color(0.64, 0.82, 1.0)),
    fabric: uniform(opts.legacyNear ? 0 : 1), /* cloth thickness, folds, hair strands, skin sheen (0 = the first version, for comparisons) */
    face: uniform(opts.faceLegacy ? 0 : 1), /* modelled eyes, blinks, gaze, expression, skin shading (0 = the first faces, for comparisons) */
    time: uniform(0), /* the people's clock (s), slowed by the motion knob */
    debugSun: uniform(0), /* 1 paints people by the sunlight they receive (white lit, black shaded); 2 shadow-map coordinates */
    shadow: uniform(K.shadow), contact: uniform(K.contact), shadowTint: uniform(new THREE.Color(0.42, 0.47, 0.6)),
    wet: uniform(0), /* rain wetness 0..1, written from the weather; no shader reads it (per-person wetness is iH.y) */
  };

  // ---------------------------------------------------------------- bake and geometry
  const t0 = performance.now();
  const bk = Bd.bake();
  // animTex: RGBA32F, TEX_W (75) texels x rows (template x clip x frame); texel layout at bodies.js bake()
  const animTex = new THREE.DataTexture(bk.data, bk.width, bk.rows, THREE.RGBAFormat, THREE.FloatType);
  animTex.minFilter = animTex.magFilter = THREE.NearestFilter; animTex.generateMipmaps = false; animTex.needsUpdate = true;
  const bakeMs = performance.now() - t0;
  // four levels: face (modelled eyes and lids, close up), near (sculpted body, painted face), mid, cards
  const geo = { face: [], near: [], mid: [] }, verts = { face: [], near: [], mid: [] };
  for (let ti = 0; ti < TEMPLATES.length; ti++) for (const [lod, q, fl] of [['face', 1, !!opts.faceLegacy], ['near', 1, true], ['mid', 0, true]]) {
    const b = Bd.buildPerson(ti, q, bk.poses, !!opts.legacyNear, fl); geo[lod].push(Bd.personGeometry(THREE, b, ti)); verts[lod].push(b.n);
  }
  const bikeGeo = [Bd.personGeometry(THREE, Bd.buildBike(1)), Bd.personGeometry(THREE, Bd.buildBike(0))];
  const buildMs = performance.now() - t0 - bakeMs;

  // ---------------------------------------------------------------- materials
  const T = TSL;
  const { Fn, attribute, positionGeometry, normalGeometry, vec2, vec3, vec4, float, int, ivec2, textureLoad, floor, fract, mod, mix, select, step, smoothstep,
    saturate, max, min, abs, length, normalize, dot, sign, reflect, cos, sin, exp, exp2, pow, sqrt, cameraPosition, positionWorld, varyingProperty, fwidth, clamp,
    cameraViewMatrix, cameraProjectionMatrix, If } = T;
  const sstep = (a, b, x) => { const t = saturate(x.sub(a).div(b - a)); return t.mul(t).mul(t.mul(-2).add(3)); }; /* either edge order (a, b are numbers) */
  const sstepN = (a, b, x) => { const t = saturate(x.sub(a).div(b.sub(a))); return t.mul(t).mul(t.mul(-2).add(3)); };
  const comp = (v, k) => [v.x, v.y, v.z, v.w][k];
  const eq = (v, i) => float(1).sub(step(0.5, abs(v.sub(i))));
  const bit = (mask, b) => mod(floor(mask.div(exp2(b))), 2);
  const unpack = c => { const r = floor(c.div(65536)), g = mod(floor(c.div(256)), 256), b = mod(c, 256); return pow(vec3(r, g, b).div(255), vec3(2.2)); };
  const sat = c => mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, U.colour);
  const rotY = (v, a) => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))); };
  const rotX = (v, a) => { const c = cos(a), s = sin(a); return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))); };
  const rotZ = (v, a) => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z); };
  const tpl = st => mod(floor(st), 4);
  const HEADJ = TEMPLATES.map((t, i) => Bd.restJoints(i).head), PELY = TEMPLATES.map((t, i) => Bd.restJoints(i).pelvis[1]), CHY = TEMPLATES.map((t, i) => Bd.restJoints(i).chest[1]);
  const byTpl = (t, v) => select(t.lessThan(0.5), float(v[0]), select(t.lessThan(1.5), float(v[1]), float(v[2])));
  const kOf = t => select(t.lessThan(0.5), float(1), select(t.lessThan(1.5), float(0.935), float(0.66))); /* template leg scale */
  const hsOf = t => select(t.lessThan(0.5), float(1), select(t.lessThan(1.5), float(0.965), float(0.87))); /* head scale */
  const tex = (col, row) => textureLoad(animTex, ivec2(int(col), int(row)));
  const frames = (base, n, ph) => { const f = ph.mul(n).toVar(), f0 = floor(f); return { r0: base.add(mod(f0, n)), r1: base.add(mod(f0.add(1), n)), t: f.sub(f0) }; };
  const boneRows = (bone, A, Bc, w) => [0, 1, 2].map(k => { const c = bone.mul(3).add(k);
    return mix(mix(tex(c, A.r0), tex(c, A.r1), A.t), mix(tex(c, Bc.r0), tex(c, Bc.r1), Bc.t), w).toVar(); });
  const xf = (M, p) => vec3(dot(M[0].xyz, p).add(M[0].w), dot(M[1].xyz, p).add(M[1].w), dot(M[2].xyz, p).add(M[2].w));
  const xn = (M, n) => vec3(dot(M[0].xyz, n), dot(M[1].xyz, n), dot(M[2].xyz, n));
  // iG packs: x = sleeve index + 4 * leg index, y = left foot yaw lock, z = style + 32 * sunlight (0..31), w = right foot yaw lock
  const SLV = [0.06, 0.3, 0.72, 1.05], LGS = [0.0, 0.43, 0.8, 1.05];
  const pick4 = (i, v) => select(i.lessThan(0.5), float(v[0]), select(i.lessThan(1.5), float(v[1]), select(i.lessThan(2.5), float(v[2]), float(v[3]))));
  // iG.x also carries the swing of hems, hair and bags (6 + 6 + 4 bits, from the CPU's spring)
  const dec = iG => ({ sleeve: pick4(mod(iG.x, 4), SLV), leg: pick4(mod(floor(iG.x.div(4)), 4), LGS), style: mod(iG.z, 32), sun: floor(iG.z.div(32)).div(31), footL: iG.y, footR: iG.w,
    swing: vec3(mod(floor(iG.x.div(16)), 64).div(63).mul(2).sub(1).mul(0.08), mod(floor(iG.x.div(65536)), 16).div(15).mul(2).sub(1).mul(0.03), mod(floor(iG.x.div(1024)), 64).div(63).mul(2).sub(1).mul(0.08)) });
  // the instance row, iA..iH (component meanings at ROW, top of this file)
  const inst = () => ({ iA: attribute('iA', 'vec4'), iB: attribute('iB', 'vec4'), iC: attribute('iC', 'vec4'), iD: attribute('iD', 'vec4'), iE: attribute('iE', 'vec4'), iF: attribute('iF', 'vec4'), iG: attribute('iG', 'vec4'), iH: attribute('iH', 'vec4') });
  const tintOf = x => vec3(floor(x.div(65536)), mod(floor(x.div(256)), 256), mod(x, 256)).div(128); /* iH.x: per-channel multiplier, 1 = none */

  // shared light: sun (times the person's sunlight), sky and ground ambient, wrap, rim, Onyro pastel and glow, haze
  // The scene's shadows on people: the host's sun shadow map, sampled as three samples it (shadow matrix, y flipped, z from [0, 1]
  // as the shadow pass wrote it, comparison sampler), with a 5-tap PCF. Without a shadow light, the per-person sunlight callback stands in.
  const shadowLight = opts.shadowLight || null, shadowDepth = shadowLight?.shadow?.map?.depthTexture || null;
  const shadowM = uniform(new THREE.Matrix4()), shadowBias = uniform(shadowLight?.shadow?.bias ?? -0.0005), shadowTexel = uniform(1 / (shadowLight?.shadow?.mapSize?.x || 2048));
  const sunShadow = (wp, nW) => {
    if (!shadowDepth) return float(1);
    const sc = shadowM.mul(vec4(wp.add(nW.mul(0.03)), 1)), c = sc.xyz.div(sc.w).toVar();
    const uv = vec2(c.x, c.y.oneMinus()).toVar(), z = c.z.add(shadowBias).toVar(), d = shadowTexel.mul(1.5); /* three 0.186's shadow matrix already gives depth in [0, 1] (measured) */
    const tap = o => T.texture(shadowDepth, uv.add(o)).compare(z);
    const sum = tap(vec2(0)).add(tap(vec2(d, 0))).add(tap(vec2(d.negate(), 0))).add(tap(vec2(0, d))).add(tap(vec2(0, d.negate()))).div(5);
    const inside = step(0, uv.x).mul(step(uv.x, 1)).mul(step(0, uv.y)).mul(step(uv.y, 1)).mul(step(z, 1));
    dbgCoord = vec3(uv, z);
    return mix(float(1), sum, inside);
  };
  let dbgCoord = null;
  const light = (albedo, n, V, dist, sunVis, sheen = null, sss = null) => {
    const L = U.sunDir, wrap = 0.18;
    // skin: light scatters under the surface, red furthest, so the terminator is soft and warm
    const wv = sss ? vec3(wrap).add(vec3(0.15, 0.065, 0.035).mul(sss)) : null;
    const diff = (sss ? saturate(vec3(dot(n, L)).add(wv).div(wv.add(1))) : saturate(dot(n, L).add(wrap).div(1 + wrap))).mul(sunVis);
    const amb = mix(U.groundColor, U.skyColor, n.y.mul(0.5).add(0.5));
    const fres = pow(float(1).sub(saturate(dot(n, V))), 3);
    const col = albedo.mul(U.sunColor.mul(diff).add(amb)).add(fres.mul(U.rim).mul(amb).mul(albedo.add(0.06))).toVar();
    if (sheen) col.addAssign(U.sunColor.mul(pow(saturate(dot(n, normalize(L.add(V)))), 18)).mul(sheen).mul(sunVis));
    if (sss) col.addAssign(U.sunColor.mul(pow(saturate(dot(n, normalize(L.add(V)))), 70)).mul(fres.mul(0.08).add(0.018)).mul(sss).mul(sunVis));
    const lum = dot(col, vec3(0.3, 0.55, 0.15));
    const tint = mix(U.tintA, U.tintB, n.y.mul(0.5).add(0.5));
    const soft = mix(col, tint.mul(lum.mul(0.7).add(0.22)), 0.6).add(tint.mul(fres).mul(0.5));
    col.assign(mix(col, soft, U.pastel).add(tint.mul(U.glow).mul(fres.mul(0.9).add(0.22)).mul(albedo.add(0.3))));
    const A = globalThis.__air?.U; if (A?.over) return A.over(col, positionWorld, cameraPosition);
    return mix(U.hazeColor, col, exp(dist.mul(U.hazeDensity).negate()));
  };

  // ---- the person (near and mid share it): skinning from the bone texture, layers, girth, head look, palette
  function personMaterial() {
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); mat.name = 'people-body'; mat.fog = false;
    const vN = varyingProperty('vec3', 'pN'), vA = varyingProperty('vec3', 'pA'), vB = varyingProperty('vec3', 'pB'), vX = varyingProperty('vec4', 'pX'), vH = varyingProperty('vec4', 'pH'), vS = varyingProperty('float', 'pS');
    // varyings (vertex -> fragment): pN world normal; pA, pB the two albedos of a two-tone part (linear RGB); pX = (along, two-tone
    // threshold, region, occlusion); pH = (rest position relative to the head pivot in head units, is-face 0/1); pS sunlight 0..1
    const vE = varyingProperty('vec4', 'pE'); /* gaze x, gaze y, blink, mouth open */
    const vW = varyingProperty('vec2', 'pW'); /* wetness 0..1, snow 0..1 (iH.y, iH.z) */
    mat.positionNode = Fn(() => {
      const { iA, iB, iC, iD, iE, iF, iG, iH } = inst();
      const sk = attribute('sk', 'vec4'), pa = attribute('pa', 'vec4'), ax = attribute('ax', 'vec3');
      const vis = bit(iF.w, sk.w), G = dec(iG);
      const g = mix(float(1), iD.x, pa.z);
      const p = ax.add(positionGeometry.sub(ax).mul(vec3(g, 1, g))).toVar(), n = normalGeometry;
      // clothes stand off the skin: sleeves (flaring a little at a short hem), trouser legs (wider toward the ankle; shorts flare),
      // the top over the waistband with a hem lip. Any sleeve or leg length, from the same geometry.
      {
        const r = pa.x, al = pa.y, kk = kOf(tpl(G.style)), tight = bit(G.style, 2);
        const armC = eq(r, RG.ARM).mul(sstepN(G.sleeve.add(0.012), G.sleeve.sub(0.012), al));
        const legC = eq(r, RG.LEG).mul(sstepN(G.leg.add(0.012), G.leg.sub(0.012), al)).mul(tight.oneMinus());
        const shortS = step(G.sleeve, 0.9), shortL = step(G.leg, 0.6);
        const inflate = armC.mul(float(0.005).add(shortS.mul(0.007).mul(sstepN(G.sleeve.sub(0.14), G.sleeve, al))))
          .add(legC.mul(float(0.006).add(shortL.oneMinus().mul(al).mul(0.012)).add(shortL.mul(0.013).mul(sstepN(G.leg.sub(0.2), G.leg, al)))))
          .add(eq(r, RG.TORSO).mul(float(0.004).add(sstep(0.24, 0.26, al).mul(0.003)).add(sstep(0.24, 0.26, al).mul(sstep(0.33, 0.27, al)).mul(0.006))));
        p.addAssign(normalGeometry.mul(inflate.mul(kk).mul(U.fabric)));
      }
      // ---- face life: each person's own clock (seeded from their colours) gives blinks every 3-6 s, small saccades,
      // a mouth that moves in syllables and phrases while they talk (the talk clip), smiles that come and go, raised brows
      // face state, worked out once per person on the CPU (faceState) and packed in six 4-bit steps into iD.w (cyclists keep it for lean)
      // packed (24 bits): gaze x, y (4 bits each), blink, mouth open, smile (-1 pucker .. 1), brows (-1 frown .. 1 raised),
      // lids (-1 squint .. 1 wide) in 3 bits each, and one bit for a one-sided smile; cyclists keep the slot for their lean
      const fq = iD.w.mul(bit(G.style, 4).oneMinus()), fb = (sh, bits) => mod(floor(fq.div(2 ** sh)), 2 ** bits);
      const sg3 = sh => fb(sh, 3).sub(3).div(3); /* signed: steps -3..3, so neutral is exactly 0 */
      const gaze = vec2(fb(0, 4).div(15).mul(0.9).sub(0.45), fb(4, 4).div(15).mul(0.6).sub(0.3)).mul(U.face).toVar();
      const blink = fb(8, 3).div(7).mul(U.face).toVar(), open = fb(11, 3).div(7).mul(U.face).toVar();
      const smile = sg3(14).mul(U.face).toVar(), brow = sg3(17).mul(U.face).toVar(), lid = sg3(20).mul(U.face).toVar(), oneSide = fb(23, 1);
      vE.assign(vec4(gaze, blink, open));
      {
        // expressions in the rest pose, from baked per-vertex weights (fw: mouth corners, cheeks, jaw, brows): a few multiplies
        const fw = attribute('fw', 'vec4'), hsv = hsOf(tpl(G.style)), sx = sign(positionGeometry.x.sub(ax.x)), isF = eq(pa.x, RG.FACE);
        const up = max(smile, 0).mul(mix(float(1), float(0.25), oneSide.mul(step(sx, 0)))), pk = max(smile.negate(), 0), bu = max(brow, 0), bd = max(brow.negate(), 0);
        p.addAssign(vec3(sx.mul(fw.x.mul(up.mul(0.0012).sub(pk.mul(0.0022))).sub(fw.w.mul(bd).mul(0.0012))),
          fw.x.mul(up).mul(0.0026).add(fw.y.mul(up).mul(0.0014)).sub(fw.z.mul(open).mul(0.0055)).add(fw.w.mul(bu.mul(0.0025).sub(bd.mul(0.0018)))),
          fw.y.mul(up).mul(0.001).sub(fw.x.mul(up).mul(0.0008)).add(fw.x.mul(pk).mul(0.0018)).sub(fw.z.mul(open).mul(0.0015)).add(fw.w.mul(bd).mul(0.0008))).mul(hsv).mul(isF));
        // each person's own face: jaw width, cheek fullness, brow, chin, nose size, ears (from a seed in their colours)
        const sdv = fract(sin(iE.x.mul(0.000123).add(iE.z.mul(0.000371)).add(iE.w.mul(0.000117)).add(iF.x.mul(0.000213))).mul(43758.5453)).toVar();
        const tr = k => fract(sdv.mul(k)).sub(0.5);
        p.addAssign(vec3(sx.mul(fw.z).mul(tr(3.1)).mul(0.007), 0, fw.w.mul(tr(5.3)).mul(0.003).add(fw.z.mul(tr(7.7)).mul(0.004))).mul(hsv).mul(isF).mul(U.face));
        p.addAssign(normalGeometry.mul(fw.y.mul(tr(11.3)).mul(0.005).mul(hsv).mul(isF).mul(U.face)));
        const isN = eq(pa.x, RG.NOSE), isE = eq(pa.x, RG.EAR);
        p.assign(mix(p, ax.add(p.sub(ax).mul(float(1).add(tr(13.9).mul(0.3).mul(U.face)))), isN));
        // ears: each person's size; tucked in under long hair, hidden under a hood or headscarf
        const earK = float(1).add(tr(17.3).mul(0.22).mul(U.face)).mul(float(1).sub(bit(iF.w, LY.HAIRLONG).mul(0.45))).mul(float(1).sub(bit(iF.w, LY.HOOD).mul(0.85)));
        p.assign(mix(p, ax.add(p.sub(ax).mul(earK)), isE));
        // lids turn about the eye's centre: the upper lid closes in a blink, follows the eye down, lifts when wide, drops in a squint;
        // the lower lid lifts in a smile and a squint
        const isU = eq(pa.x, RG.LIDU), isL = eq(pa.x, RG.LIDL), off = pa.y, sq = max(lid.negate(), 0), wd = max(lid, 0);
        const phU = blink.mul(0.68).add(max(gaze.y.negate(), 0).mul(0.9)).add(up.mul(0.04)).add(sq.mul(0.14)).sub(wd.mul(0.13)).mul(float(1).sub(sstep(0, 1.2, off)));
        const phL = blink.mul(0.1).add(up.mul(0.12)).add(sq.mul(0.16)).negate().mul(float(1).sub(sstep(0, 0.9, off)));
        p.assign(mix(p, ax.add(rotX(p.sub(ax), phU.mul(isU).add(phL.mul(isL)))), isU.add(isL)));
      }
      {
        // secondary motion: skirt and coat hems, long hair and bags swing with the body (the spring is on the CPU; G.swing in metres)
        const lay = sk.w, t3 = tpl(G.style), kk = kOf(t3), y = positionGeometry.y;
        const hem = eq(lay, LY.SKIRT).add(eq(lay, LY.SKIRTLONG)).add(eq(lay, LY.COATLOWER)).add(eq(lay, LY.COATLONG));
        const fHem = pow(saturate(byTpl(t3, PELY).sub(y).div(kk.mul(0.75))), 1.4).mul(hem);
        const fHair = saturate(byTpl(t3, HEADJ.map(h => h[1])).add(0.02).sub(y).div(kk.mul(0.28))).mul(eq(lay, LY.HAIRLONG)).mul(0.8);
        const fBag = saturate(byTpl(t3, CHY).sub(y).div(kk.mul(0.35))).mul(eq(lay, LY.BAG)).mul(0.8);
        const fa = fHem.add(fHair).add(fBag);
        p.addAssign(vec3(G.swing.x.mul(fa), G.swing.y.mul(fHair.add(fBag)), G.swing.z.mul(fa)).mul(U.fabric));
      }
      const A = frames(iB.x, iB.y, iB.z), Bc = frames(iC.x, iC.y, iC.z);
      const M0 = boneRows(sk.x, A, Bc, iB.w), M1 = boneRows(sk.y, A, Bc, iB.w), w = sk.z;
      const pp = xf(M0, p).mul(w).add(xf(M1, p).mul(w.oneMinus())).toVar();
      const nn = xn(M0, n).mul(w).add(xn(M1, n).mul(w.oneMinus())).toVar();
      // a planted foot keeps its heading while the body turns: turn it back about the ankle
      const fL = eq(sk.x, B.FOOT_L).add(eq(sk.x, B.TOE_L)), fR = eq(sk.x, B.FOOT_R).add(eq(sk.x, B.TOE_R)), fo = G.footL.mul(fL).add(G.footR.mul(fR));
      const ank = mix(xf(M1, ax), xf(M0, ax), eq(sk.x, B.FOOT_L).add(eq(sk.x, B.FOOT_R))).toVar();
      pp.assign(mix(pp, ank.add(rotY(pp.sub(ank), fo)), fL.add(fR))); nn.assign(mix(nn, rotY(nn, fo), fL.add(fR)));
      // the head turns to look (about the skinned head joint)
      const h0 = eq(sk.x, B.HEAD), h1 = eq(sk.y, B.HEAD), lf = h0.mul(w).add(h1.mul(w.oneMinus()));
      const tt = tpl(G.style), HJ = select(tt.lessThan(0.5), vec3(...HEADJ[0]), select(tt.lessThan(1.5), vec3(...HEADJ[1]), vec3(...HEADJ[2]))); /* the head joint at rest */
      const piv = mix(xf(M1, HJ), xf(M0, HJ), h0).toVar();
      // iD.z = pitch + 4 * tilt steps (0.025 rad each): heads tilt as well as turn and nod
      const tq = floor(iD.z.add(2).div(4)), hy = iD.y.mul(lf), hp = iD.z.sub(tq.mul(4)).mul(lf), hr = tq.mul(0.025).mul(lf);
      pp.assign(piv.add(rotY(rotX(rotZ(pp.sub(piv), hr), hp), hy))); nn.assign(rotY(rotX(rotZ(nn, hr), hp), hy));
      // lean (cyclists), scale, heading
      const s = iC.w;
      const roll = iD.w.mul(bit(G.style, 4));
      const local = rotZ(pp, roll.negate()).mul(s), world = iA.xyz.add(rotY(local, iA.w));
      vN.assign(rotY(rotZ(nn, roll.negate()), iA.w));
      // palette by region (branch-free sums)
      const tn = tintOf(iH.x).toVar(); /* the host's per-person tint, on clothes only */
      const st = G.style, top = unpack(iE.x).mul(tn), bot = unpack(iE.y).mul(tn), skin = unpack(iE.z), hair = unpack(iE.w), shoes = unpack(iF.x).mul(tn), coat = unpack(iF.y).mul(tn), extra = unpack(iF.z).mul(tn);
      vW.assign(iH.yz);
      const tights = bit(st, 2), hoodCoat = bit(st, 3), r = pa.x;
      // irises: brown in most people; blue, grey or green more likely with light hair and skin
      const seed = fract(sin(iE.x.mul(0.000123).add(iE.z.mul(0.000371)).add(iE.w.mul(0.000117)).add(iF.x.mul(0.000213))).mul(43758.5453));
      const hl = dot(hair, vec3(0.3, 0.55, 0.15)), sl = dot(skin, vec3(0.3, 0.55, 0.15)), s2 = fract(seed.mul(7.13)), s3 = fract(seed.mul(13.7));
      const lightIris = mix(mix(vec3(0.16, 0.27, 0.42), vec3(0.24, 0.29, 0.33), step(0.5, s3)), vec3(0.14, 0.21, 0.1), step(0.8, s3));
      const darkIris = mix(mix(vec3(0.07, 0.035, 0.015), vec3(0.13, 0.07, 0.03), step(0.45, s3)), vec3(0.2, 0.13, 0.05), step(0.85, s3));
      const iris = mix(darkIris, lightIris, step(s2, smoothstep(0.02, 0.15, hl).mul(smoothstep(0.25, 0.5, sl)).mul(0.75)));
      const colA = skin.mul(eq(r, RG.SKIN).add(eq(r, RG.FACE)).add(eq(r, RG.LIDU)).add(eq(r, RG.LIDL)).add(eq(r, RG.NOSE)).add(eq(r, RG.EAR).mul(vec3(1.05, 0.96, 0.95)))).add(iris.mul(eq(r, RG.EYE))).add(top.mul(eq(r, RG.TOP).add(eq(r, RG.ARM)))).add(bot.mul(eq(r, RG.BOTTOM)))
        .add(shoes.mul(eq(r, RG.SHOES))).add(hair.mul(eq(r, RG.HAIR))).add(coat.mul(eq(r, RG.COAT))).add(extra.mul(eq(r, RG.EXTRA)))
        .add(shoes.mul(0.75).add(0.01).mul(eq(r, RG.BAG))).add(vec3(0.025).mul(eq(r, RG.DARK))).add(mix(bot, shoes.mul(0.6), tights).mul(eq(r, RG.LEG)))
        .add(mix(extra, coat, hoodCoat).mul(eq(r, RG.HOODSHELL)))
        .add(mix(vec3(0.035), vec3(0.78, 0.76, 0.72), step(0.25, dot(shoes, vec3(0.3, 0.55, 0.15)))).mul(eq(r, RG.SOLE))); /* rubber soles: white under light shoes, dark under dark */
      // two-tone parts: sleeves (top, then skin), trouser legs (bottom, then skin), the torso (waistband, then top)
      const torso = eq(r, RG.TORSO), two = eq(r, RG.ARM).add(eq(r, RG.LEG));
      const faceLike = eq(r, RG.FACE).add(eq(r, RG.LIDU)).add(eq(r, RG.LIDL)); /* brows and lashes take the hair colour (vB) */
      vA.assign(sat(mix(colA, bot, torso))); vB.assign(mix(mix(mix(sat(colA), skin, two), sat(top), torso), hair, faceLike));
      const thr = mix(mix(float(2), select(eq(r, RG.ARM).greaterThan(0.5), G.sleeve, G.leg), two), float(0.25), torso);
      vX.assign(vec4(pa.y, thr, r, pa.w));
      vS.assign(G.sun);
      vH.assign(vec4(positionGeometry.sub(ax).div(hsOf(tpl(st))), eq(r, RG.FACE)));
      return mix(iA.xyz, world, vis);
    })();
    mat.colorNode = Fn(() => {
      const toCam = cameraPosition.sub(positionWorld).toVar(), dist = length(toCam), V = toCam.div(max(dist, 1e-4)).toVar();
      const n0 = normalize(vN).toVar(), n = select(dot(n0, V).lessThan(0), n0.negate(), n0).toVar();
      const along = vX.x, thr = vX.y, fw = max(fwidth(along), 0.004);
      const albedo = mix(vA, vB, smoothstep(thr.sub(fw), thr.add(fw), along)).toVar();
      // a face, simply: eyes, brows, lips (rest-pose position relative to the head joint, in head units)
      const h = vH.xyz, face = vH.w.mul(step(0.045, h.z)), F = U.face, fx = abs(h.x);
      const isEye = eq(vX.z, RG.EYE), isU = eq(vX.z, RG.LIDU), isL = eq(vX.z, RG.LIDL);
      If(vH.w.add(isEye).add(isU).add(isL).greaterThan(0.5), () => {
      const ex = fx.sub(0.031), ey = h.y.sub(0.094);
      // painted eyes where there are no modelled ones (mid detail; along = 1), closed in a blink
      const eye = sstep(0.0105, 0.0055, length(vec2(ex, ey.mul(1.7)))).mul(face).mul(step(0.5, along)).mul(vE.z.oneMinus());
      const brow = sstep(0.0045, 0.002, abs(ey.sub(0.019).add(ex.mul(ex).mul(4)))).mul(step(abs(ex), 0.019)).mul(face);
      const browF = sstep(0.0035, 0.0012, abs(ey.sub(0.021).add(ex.mul(ex).mul(5)))).mul(sstep(0.024, 0.012, abs(ex.add(0.004)))).mul(sstep(-0.034, -0.026, ex)).mul(face); /* tapered toward the temple */
      const lip = sstep(0.006, 0.003, abs(h.y.sub(0.034))).mul(sstep(0.022, 0.016, fx)).mul(face);
      // skin colour: warmer cheeks and nose tip, a little shade under the eyes and at the mouth's corners (faces, new version)
      const gg = (dx, dy, r) => exp(dx.mul(dx).add(dy.mul(dy)).div(r * r).negate());
      const flush = gg(fx.sub(0.042), h.y.sub(0.06), 0.02).mul(0.45).add(gg(fx, h.y.sub(0.071), 0.011).mul(0.15).mul(step(0.08, h.z)));
      albedo.mulAssign(mix(vec3(1), vec3(1.05, 0.98, 0.97), flush.mul(face).mul(F)));
      albedo.mulAssign(float(1).sub(gg(fx.sub(0.031), h.y.sub(0.078), 0.01).mul(0.12).add(gg(fx.sub(0.025), h.y.sub(0.042), 0.006).mul(0.12)).mul(face).mul(F)));
      albedo.assign(mix(albedo, albedo.mul(vec3(0.82, 0.62, 0.6)), lip.mul(mix(float(0.6), float(0.75), F))));
      albedo.assign(mix(albedo, mix(albedo.mul(0.35), vB.mul(0.85), F), mix(brow.mul(0.8), browF.mul(0.9), F)));
      albedo.assign(mix(albedo, vec3(0.018, 0.014, 0.012), eye.mul(0.85)));
      // the open mouth: a dark line between the lips that widens as the jaw drops
      const mouth = sstepN(float(0.0012).add(vE.w.mul(0.0035)), float(0.0003), abs(h.y.sub(0.0335).add(fx.mul(fx).mul(3)))).mul(sstep(0.02, 0.012, fx)).mul(face).mul(min(vE.w.mul(2.5), 0.85));
      albedo.assign(mix(albedo, vec3(0.13, 0.045, 0.045), mouth));
      // eyes: sclera, an iris with streaks and a darker rim, the pupil, shaded under the upper lid
      const ed = normalize(h), gz = normalize(vec3(vE.x, vE.y, 1)), ce = dot(ed, gz);
      const qv = ed.sub(gz.mul(ce)), ang = T.atan(qv.y, qv.x), streak = sin(ang.mul(23).add(sin(ang.mul(7)).mul(2))).mul(0.12).add(0.9);
      const sclera = mix(vec3(0.74, 0.71, 0.68), vec3(0.8, 0.6, 0.58), smoothstep(0.55, 0.95, abs(ed.x)).mul(0.35));
      const irisCol = vA.mul(streak).mul(mix(float(1), float(0.45), sstep(0.9, 0.873, ce))).mul(sstep(0.873, 0.99, ce).mul(0.6).add(0.7));
      const eyeCol = mix(mix(sclera, irisCol, smoothstep(0.866, 0.878, ce)), vec3(0.006), smoothstep(0.982, 0.987, ce)).mul(mix(float(0.45), float(1), sstep(0.62, 0.12, ed.y)));
      albedo.assign(mix(albedo, eyeCol, isEye));
      // lids: lashes along the edge (upper darker), the crease above
      const lash = sstep(0.09, 0.0, along).mul(isU).add(sstep(0.05, 0.0, along).mul(isL).mul(0.55));
      albedo.mulAssign(mix(vec3(1), vec3(0.95, 0.93, 0.92), isU.add(isL)));
      albedo.mulAssign(float(1).sub(exp(along.sub(0.5).div(0.06).pow(2).negate()).mul(isU).mul(0.2)));
      albedo.assign(mix(albedo, vB.mul(0.3).add(0.004), lash.mul(0.92)));
      });
      const isHair = eq(vX.z, RG.HAIR), isSkin = eq(vX.z, RG.SKIN).add(eq(vX.z, RG.FACE)).add(eq(vX.z, RG.NOSE)).add(eq(vX.z, RG.EAR)).add(isU).add(isL).add(step(thr, along).mul(eq(vX.z, RG.ARM).add(eq(vX.z, RG.LEG))));
      // hair: fine strands round the head and clumps, darker toward the roots
      const hang = T.atan(h.x, h.z), strand = sin(hang.mul(70).add(sin(h.y.mul(38)).mul(1.6))).mul(0.5).add(0.5), clump = sin(hang.mul(15).add(sin(h.y.mul(9)).mul(2.5))).mul(0.5).add(0.5);
      albedo.mulAssign(mix(float(1), float(0.72).add(strand.mul(0.2)).add(clump.mul(0.14)), isHair.mul(U.fabric)));
      // cloth folds: soft bands at knees, ankles, elbows and the waist (where clothes bunch)
      const r = vX.z, cov = step(along, thr);
      const win = eq(r, RG.LEG).mul(exp(along.sub(0.53).div(0.06).pow(2).negate()).add(exp(along.sub(0.94).div(0.05).pow(2).negate())))
        .add(eq(r, RG.ARM).mul(exp(along.sub(0.5).div(0.06).pow(2).negate()))).mul(cov)
        .add(eq(r, RG.TORSO).mul(exp(along.sub(0.29).div(0.025).pow(2).negate())).mul(0.4));
      // broken up round the limb (h: rest position) so they read as creases, not stripes
      const fold = sin(along.mul(190).add(sin(along.mul(41)).mul(2)).add(sin(T.atan(h.x, h.z).mul(3)).mul(1.5))).mul(0.5).add(0.5).pow(3).mul(win);
      albedo.mulAssign(float(1).sub(fold.mul(0.15).mul(U.fabric)));
      // per person (iH.y, iH.z): wet clothes and hair go darker; snow settles on what faces up. Both 0 by default (no change).
      const cloth = saturate(float(1).sub(isSkin).sub(eq(vX.z, RG.EYE)));
      albedo.mulAssign(float(1).sub(vW.x.mul(0.45).mul(cloth)));
      albedo.assign(mix(albedo, vec3(0.86, 0.88, 0.92), vW.y.mul(sstep(0.3, 0.85, n0.y)).mul(cloth)));
      const sunV = shadowDepth ? sunShadow(positionWorld, n0) : vS;
      const col = light(albedo.mul(mix(float(1), vX.w, 0.9)), n, V, dist, sunV, isHair.mul(0.12).add(isSkin.mul(0.045).mul(U.fabric)).add(0.015), isSkin.mul(F)).toVar();
      // the eye is wet: a sharp glint of the sun and a faint sky reflection
      const fr = pow(float(1).sub(saturate(dot(n, V))), 4);
      col.addAssign(U.sunColor.mul(pow(saturate(dot(reflect(V.negate(), n), U.sunDir)), 300)).mul(sunV).mul(1.5).add(U.skyColor.mul(fr.mul(0.5).add(0.06))).mul(isEye));
      return mix(mix(col, vec3(sunV), U.debugSun.min(1)), dbgCoord || vec3(0), step(1.5, U.debugSun)); /* debug: 1 received sunlight in grey, 2 shadow-map coordinates */
    })();
    return mat;
  }

  // ---- far: an animated card. The baked keypoints, projected on a camera-facing plane, are drawn as shaded capsules.
  function cardMaterial() {
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true }); mat.name = 'people-card'; mat.fog = false;
    const PTS = ['headC', 'neck', 'pelvis', 'kneeL', 'ankleL', 'kneeR', 'ankleR', 'elbowL', 'handL', 'elbowR', 'handR'];
    const vq = [0, 1, 2, 3, 4, 5].map(i => varyingProperty('vec4', 'cQ' + i)); /* 11 points (u, v) + 2 spare */
    const vd = [0, 1].map(i => varyingProperty('vec4', 'cD' + i)); /* depths: kneeL ankleL kneeR ankleR elbowL handL elbowR handR */
    const vM = varyingProperty('vec4', 'cM'); /* side u, side depth, forward u, forward depth */
    const vP = varyingProperty('vec4', 'cP'); /* card-plane position (u, v), basis R (x, z) */
    const vC = [0, 1].map(i => varyingProperty('vec4', 'cC' + i)); /* 7 colours (15-bit) + layer mask */
    const vF = varyingProperty('vec4', 'cF'); /* sleeve, leg, style, sunlight + scale*k packed below */
    const vK = varyingProperty('vec4', 'cK'); /* size scale, head scale, distance, root y (with vq[5].zw = root x, z: the card's world place) */
    const q15 = c => { const q = floor(c.pow(1 / 2.2).mul(31).add(0.5)); return q.x.mul(1024).add(q.y.mul(32)).add(q.z); };
    const u15 = v => { const i = floor(v.add(0.5)); return pow(vec3(floor(i.div(1024)), mod(floor(i.div(32)), 32), mod(i, 32)).div(31), vec3(2.2)); };
    mat.vertexNode = Fn(() => {
      const { iA, iB, iC, iD, iE, iF, iG, iH } = inst();
      const G = dec(iG), corner = positionGeometry.xy, root = iA.xyz, s = iC.w, st = G.style, t = tpl(st), k = kOf(t), S = s.mul(k).toVar();
      const bike = bit(st, 4), umb = bit(iF.w, LY.UMBRELLA);
      const tcv = cameraPosition.xz.sub(root.xz), tc = tcv.div(max(length(tcv), 1e-3)).toVar();
      const R = vec3(tc.y, 0, tc.x.negate()), TC = vec3(tc.x, 0, tc.y);
      const halfW = S.mul(float(0.62).add(bike.mul(0.55))), halfH = S.mul(float(0.98).add(umb.mul(0.32))).add(0.04);
      const cy = halfH.sub(0.02);
      const world = root.add(R.mul(corner.x.mul(halfW))).add(vec3(0, cy.add(corner.y.mul(halfH)), 0));
      // nearest frame of the stronger clip
      const useB = step(0.5, iB.w), base = mix(iB.x, iC.x, useB), n = mix(iB.y, iC.y, useB), ph = mix(iB.z, iC.z, useB);
      const row = base.add(mod(floor(ph.mul(n).add(0.5)), n)).toVar();
      const roll = iD.w.mul(bit(G.style, 4)), kp = name => { const P = tex(NB * 3 + KPI[name], row).xyz; return rotY(rotZ(P, roll.negate()).mul(s), iA.w).toVar(); };
      const uv = name => { const W = kp(name); return [dot(W, R), W.y, dot(W, TC)]; };
      const P = PTS.map(uv);
      for (let i = 0; i < 6; i++) { const a = P[i * 2], b = P[i * 2 + 1] || [root.x, root.z]; vq[i].assign(vec4(a[0], a[1], b[0], b[1])); }
      vd[0].assign(vec4(P[3][2], P[4][2], P[5][2], P[6][2])); vd[1].assign(vec4(P[7][2], P[8][2], P[9][2], P[10][2]));
      const left = vec3(cos(iA.w), 0, sin(iA.w).negate()), fwd = vec3(sin(iA.w), 0, cos(iA.w));
      vM.assign(vec4(dot(left, R), dot(left, TC), dot(fwd, R), dot(fwd, TC)));
      vP.assign(vec4(corner.x.mul(halfW), cy.add(corner.y.mul(halfH)), R.x, R.z));
      // tint, wetness and snow (iH) folded into the colours here: a far figure has no normals to settle snow on, so it whitens a little
      const tn = tintOf(iH.x), wk = float(1).sub(iH.y.mul(0.45)), sn = iH.z.mul(0.35), ws = c => mix(c.mul(wk), vec3(0.86, 0.88, 0.92), sn);
      const top = ws(unpack(iE.x).mul(tn)), bot = ws(unpack(iE.y).mul(tn)), skin = unpack(iE.z), hair = ws(unpack(iE.w)), shoes = ws(unpack(iF.x).mul(tn)), coat = ws(unpack(iF.y).mul(tn)), extra = ws(unpack(iF.z).mul(tn));
      vC[0].assign(vec4(q15(sat(top)), q15(sat(bot)), q15(skin), q15(hair))); vC[1].assign(vec4(q15(sat(shoes)), q15(sat(coat)), q15(sat(extra)), iF.w));
      vF.assign(vec4(G.sleeve, G.leg, st, G.sun));
      const vpos = cameraViewMatrix.mul(vec4(world, 1));
      vK.assign(vec4(S, hsOf(t).mul(s), length(vpos.xyz), root.y));
      return cameraProjectionMatrix.mul(vpos);
    })();
    // the figure: capsules, the nearest-to-camera surface wins; normals from the capsule cross-section
    const figure = () => {
      const p = vP.xy, R = vec3(vP.z, 0, vP.w), TC = vec3(vP.w.negate(), 0, vP.z), UP = vec3(0, 1, 0);
      const Q = i => [comp(vq[i >> 1], i % 2 * 2), comp(vq[i >> 1], i % 2 * 2 + 1)];
      const pt = name => { const i = PTS.indexOf(name); const [u, v] = Q(i); return vec2(u, v); };
      const S = vK.x, hs = vK.y, mask = vC[1].w, st = vF.z;
      const top = u15(vC[0].x), bot = u15(vC[0].y), skin = u15(vC[0].z), hair = u15(vC[0].w), shoes = u15(vC[1].x), coat = u15(vC[1].y), extra = u15(vC[1].z);
      const sleeve = vF.x, legT = vF.y, tights = bit(st, 2), hoodCoat = bit(st, 3), bike = bit(st, 4);
      const has = l => bit(mask, l);
      const coatOn = has(LY.COAT), lowOn = has(LY.COATLOWER), longOn = has(LY.COATLONG);
      const legC = mix(bot, shoes.mul(0.6), tights);
      const best = { f: float(-9).toVar(), c: vec3(0).toVar(), n: vec3(0, 0, 1).toVar(), d: float(9).toVar() };
      const cap = (a, b, r, col, da, db, r2 = null) => {
        const pa = p.sub(a), ba = b.sub(a), h = clamp(dot(pa, ba).div(max(dot(ba, ba), 1e-6)), 0, 1), q = pa.sub(ba.mul(h)), rr = r2 ? mix(r, r2, h) : r;
        const dq = length(q), d = dq.sub(rr);
        const front = mix(da, db, h).add(sqrt(max(rr.mul(rr).sub(dq.mul(dq)), 0)));
        const win = step(d, 0).mul(step(best.f, front));
        const qn = q.div(max(rr, 1e-4));
        const nrm = R.mul(qn.x).add(UP.mul(qn.y)).add(TC.mul(sqrt(max(float(1).sub(dot(qn, qn)), 0))));
        best.f.assign(mix(best.f, front, win)); best.c.assign(mix(best.c, col, win)); best.n.assign(mix(best.n, nrm, win)); best.d.assign(min(best.d, d));
      };
      const ell = (c, rx, ry, col, depth) => { /* filled ellipse */
        const q = p.sub(c).div(vec2(rx, ry)), l = length(q), d = l.sub(1).mul(min(rx, ry));
        const win = step(d, 0).mul(step(best.f, depth));
        const nrm = R.mul(q.x).add(UP.mul(q.y)).add(TC.mul(sqrt(max(float(1).sub(dot(q, q)), 0)))).normalize();
        best.f.assign(mix(best.f, depth, win)); best.c.assign(mix(best.c, col, win)); best.n.assign(mix(best.n, nrm, win)); best.d.assign(min(best.d, d));
      };
      const sideU = vM.x, sideD = vM.y, fwdU = vM.z, fwdD = vM.w;
      const neck = pt('neck'), pelvis = pt('pelvis'), head = pt('headC');
      const shL = neck.add(vec2(sideU.mul(0.17).mul(S), S.mul(-0.045))), shR = neck.add(vec2(sideU.mul(-0.17).mul(S), S.mul(-0.045)));
      const hipL = pelvis.add(vec2(sideU.mul(0.09).mul(S), S.mul(-0.04))), hipR = pelvis.add(vec2(sideU.mul(-0.09).mul(S), S.mul(-0.04)));
      const dShL = sideD.mul(0.17).mul(S), dShR = dShL.negate(), dHL = sideD.mul(0.09).mul(S), dHR = dHL.negate();
      const D = vd[0], E = vd[1];
      const g = S; /* girths in template units */
      const torsoC = mix(top, coat, coatOn), armUp = mix(mix(skin, top, step(0.2, sleeve)), coat, coatOn), armLo = mix(mix(skin, top, step(0.72, sleeve)), coat, coatOn);
      const thighC = mix(mix(skin, legC, step(0.3, legT)), legC, tights), shinC = mix(mix(skin, legC, step(0.72, legT)), legC, tights);
      // legs and feet
      for (const [hp, kn, an, dh, dk, da] of [[hipL, pt('kneeL'), pt('ankleL'), dHL, D.x, D.y], [hipR, pt('kneeR'), pt('ankleR'), dHR, D.z, D.w]]) {
        cap(hp, kn, g.mul(0.075), thighC, dh, dk, g.mul(0.058));
        cap(kn, an, g.mul(0.055), shinC, dk, da, g.mul(0.038));
        cap(an.add(vec2(fwdU.mul(-0.03).mul(g), g.mul(-0.05))), an.add(vec2(fwdU.mul(0.14).mul(g), g.mul(-0.065))), g.mul(0.042), shoes, da, da.add(fwdD.mul(0.14).mul(g)));
      }
      // body, skirt, coat
      cap(hipL, hipR, g.mul(0.095), mix(bot, coat, lowOn), dHL, dHR);
      cap(neck.add(vec2(0, g.mul(-0.06))), pelvis.add(vec2(0, g.mul(0.02))), g.mul(0.135), torsoC, float(0), float(0), g.mul(0.13));
      cap(shL, shR, g.mul(0.062), torsoC, dShL, dShR);
      const skirtOn = has(LY.SKIRT), skirtLong = has(LY.SKIRTLONG);
      const hem = mix(g.mul(0.42), pelvis.y.sub(g.mul(0.1)), skirtLong);
      cap(pelvis, pelvis.sub(vec2(0, hem.mul(skirtOn))), g.mul(0.15).mul(skirtOn), bot, float(0.08), float(0.12), g.mul(mix(float(0.21), float(0.26), skirtLong)).mul(skirtOn));
      const coatHem = mix(g.mul(0.36), pelvis.y.sub(g.mul(0.12)), longOn).mul(lowOn);
      cap(pelvis.add(vec2(0, g.mul(0.05))), pelvis.sub(vec2(0, coatHem)), g.mul(0.15).mul(lowOn), coat, float(0.1), float(0.14), g.mul(mix(float(0.19), float(0.25), longOn)).mul(lowOn));
      // arms and hands
      for (const [sh, el, hd, ds, de, dw] of [[shL, pt('elbowL'), pt('handL'), dShL, E.x, E.y], [shR, pt('elbowR'), pt('handR'), dShR, E.z, E.w]]) {
        cap(sh, el, g.mul(0.05), armUp, ds, de, g.mul(0.04));
        cap(el, hd, g.mul(0.039), armLo, de, dw, g.mul(0.032));
        ell(hd, g.mul(0.042), g.mul(0.05), skin, dw.add(g.mul(0.04)));
      }
      // head: hair above the hairline (all of it from behind), hoods and headscarves, hats
      const hood = has(LY.HOOD), facing = fwdD, hr = hs.mul(0.098);
      const hairOn = has(LY.HAIR).add(has(LY.HAIRLONG)).min(1);
      const rel = p.sub(head).div(hr);
      const faceZone = step(rel.y, mix(float(0.28), float(-2), sstep(0.1, -0.5, facing))).mul(step(abs(rel.x.sub(fwdU.mul(0.5))), float(0.75)));
      const headCol = mix(mix(skin, hair, hairOn.mul(faceZone.oneMinus())), mix(extra, coat, hoodCoat), hood.mul(mix(float(1), float(0), faceZone.mul(step(rel.y, 0.5)))));
      ell(head, hr.mul(0.82), hr.mul(1.08), mix(headCol, extra, has(LY.BEANIE).mul(step(0.35, rel.y))), float(0.2));
      ell(head.add(vec2(0, hr.mul(-0.4))), hr.mul(0.98).mul(has(LY.HAIRLONG)).add(1e-4), hr.mul(1.15), hair, float(0.2).sub(facing.mul(0.4)).sub(0.05));
      ell(head.add(vec2(0, hr.mul(0.45))), hr.mul(1.75).mul(has(LY.HAT)).add(1e-4), hr.mul(0.16), extra, float(0.3));
      ell(head.add(vec2(0, hr.mul(0.85))), hr.mul(0.85).mul(has(LY.HAT)).add(1e-4), hr.mul(0.45), extra, float(0.29));
      // umbrella (dome over the right hand) and bicycle (wheels and frame)
      const umb = has(LY.UMBRELLA), uc = pt('handR').add(vec2(0, g.mul(0.84)));
      ell(uc, g.mul(0.58).mul(umb).add(1e-4), g.mul(0.2), extra, float(0.6));
      cap(pt('handR'), uc, g.mul(0.008).mul(umb), vec3(0.03), float(0.3), float(0.3));
      const bs = g, wr = bs.mul(0.34), wx = max(abs(fwdU), 0.06);
      for (const zc of [-0.42, 0.62]) {
        const c = vec2(fwdU.mul(zc).mul(bs), wr), q = p.sub(c).div(vec2(wx.mul(wr), wr)), d = abs(length(q).sub(0.93)).mul(wr).sub(bs.mul(0.035)).add(bike.oneMinus().mul(9));
        const win = step(d, 0).mul(step(best.f, fwdD.mul(zc).mul(bs).sub(0.25)));
        best.f.assign(mix(best.f, fwdD.mul(zc).mul(bs).sub(0.25), win)); best.c.assign(mix(best.c, vec3(0.03), win)); best.d.assign(min(best.d, d));
      }
      const bb = vec2(0, bs.mul(0.29)), sad = vec2(fwdU.mul(-0.2).mul(bs), bs.mul(0.84)), hd = vec2(fwdU.mul(0.5).mul(bs), bs.mul(0.86));
      cap(bb, sad, bs.mul(0.022).mul(bike), extra, float(-0.2), float(-0.2)); cap(bb, hd, bs.mul(0.022).mul(bike), extra, float(-0.2), float(-0.2)); cap(sad, hd, bs.mul(0.02).mul(bike), extra, float(-0.2), float(-0.2));
      return best;
    };
    mat.colorNode = Fn(() => {
      const b = figure(), n = normalize(b.n).toVar();
      const V = vec3(vP.w.negate(), 0.12, vP.z).normalize();
      const px = max(fwidth(vP.x), 1e-4);
      return vec4(light(b.c, n, V, vK.z, shadowDepth ? sunShadow(vec3(vq[5].z, vK.w, vq[5].w).add(vec3(vP.z, 0, vP.w).mul(vP.x)).add(vec3(0, vP.y, 0)), vec3(0, 1, 0)) : vF.w), saturate(float(0.5).sub(b.d.div(px))));
    })();
    return mat;
  }

  // ---- ground shadows: the same keypoints projected along the sun onto the ground, plus a soft contact patch
  function shadowMaterial() {
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }); mat.name = 'people-shadow'; mat.fog = false;
    mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.ZeroFactor; mat.blendDst = THREE.SrcColorFactor; mat.blendEquation = THREE.AddEquation;
    const PTS = ['headC', 'neck', 'pelvis', 'kneeL', 'ankleL', 'kneeR', 'ankleR', 'elbowL', 'handL', 'elbowR', 'handR'];
    const vq = [0, 1, 2, 3, 4, 5].map(i => varyingProperty('vec4', 'sQ' + i));
    // varyings: sQ0..5 the 11 keypoints projected on the ground along the sun, relative to the root (x, z pairs, m);
    // sP = (ground position of this pixel relative to the root x, z, m; scale * leg scale; sunlight 0..1); sM = (left x, z, forward x, z)
    // unit body axes on the ground; sF = (layers mask, style, umbrella open 0/1, spare)
    const vP = varyingProperty('vec4', 'sP'), vM = varyingProperty('vec4', 'sM'), vF = varyingProperty('vec4', 'sF');
    mat.vertexNode = Fn(() => {
      const { iA, iB, iC, iD, iF, iG } = inst();
      const G = dec(iG), corner = positionGeometry.xy, root = iA.xyz, s = iC.w, st = G.style, k = kOf(tpl(st)), S = s.mul(k).toVar();
      const L = U.sunDir, ly = max(L.y, 0.22), sd2 = L.xz.negate().div(max(length(L.xz), 1e-3)).toVar();
      const across = vec2(sd2.y.negate(), sd2.x), len = S.mul(1.85).mul(length(L.xz)).div(ly).min(S.mul(7)).mul(step(0.02, U.shadow));
      const u = mix(float(-0.65).mul(S), len.add(S.mul(0.6)), corner.y.mul(0.5).add(0.5)), wdt = S.mul(0.75).add(bit(st, 4).mul(S).mul(0.6));
      const g2 = sd2.mul(u).add(across.mul(corner.x.mul(wdt)));
      const world = root.add(vec3(g2.x, 0.018, g2.y));
      const useB = step(0.5, iB.w), base = mix(iB.x, iC.x, useB), n = mix(iB.y, iC.y, useB), ph = mix(iB.z, iC.z, useB);
      const row = base.add(mod(floor(ph.mul(n).add(0.5)), n)).toVar();
      const roll = iD.w.mul(bit(G.style, 4)), proj = name => { const P = rotY(rotZ(tex(NB * 3 + KPI[name], row).xyz, roll.negate()).mul(s), iA.w).toVar(); return P.xz.sub(L.xz.mul(P.y.div(ly))); };
      const P = PTS.map(proj);
      for (let i = 0; i < 6; i++) { const a = P[i * 2], b = P[i * 2 + 1] || vec2(0); vq[i].assign(vec4(a, b)); }
      const left = vec2(cos(iA.w), sin(iA.w).negate()), fwd = vec2(sin(iA.w), cos(iA.w));
      vM.assign(vec4(left, fwd));
      vP.assign(vec4(g2, S, G.sun));
      vF.assign(vec4(iF.w, st, bit(iF.w, LY.UMBRELLA), 0));
      return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(world, 1)));
    })();
    mat.colorNode = Fn(() => {
      const p = vP.xy, S = vP.z, Q = i => vec2(comp(vq[i >> 1], i % 2 * 2), comp(vq[i >> 1], i % 2 * 2 + 1)), pt = nm => Q(PTS.indexOf(nm));
      const cov = float(0).toVar(), px = max(fwidth(p.x), 1e-4);
      const cap = (a, b, r, soft) => { const pa = p.sub(a), ba = b.sub(a), h = clamp(dot(pa, ba).div(max(dot(ba, ba), 1e-6)), 0, 1), d = length(pa.sub(ba.mul(h))).sub(r);
        cov.assign(max(cov, sstepN(soft.add(px), soft.negate(), d))); };
      const left = vM.xy, fwd = vM.zw, neck = pt('neck'), pel = pt('pelvis');
      const g = S, sf = U.shadow;
      for (const [kn, an] of [[pt('kneeL'), pt('ankleL')], [pt('kneeR'), pt('ankleR')]]) { cap(pel, kn, g.mul(0.07), g.mul(0.03)); cap(kn, an, g.mul(0.05), g.mul(0.018)); cap(an, an.add(fwd.mul(g.mul(0.14))), g.mul(0.04), g.mul(0.008)); }
      cap(neck, pel, g.mul(0.13), g.mul(0.05)); cap(neck.add(left.mul(g.mul(0.17))), neck.sub(left.mul(g.mul(0.17))), g.mul(0.06), g.mul(0.05));
      for (const [el, hd] of [[pt('elbowL'), pt('handL')], [pt('elbowR'), pt('handR')]]) { cap(neck, el, g.mul(0.045), g.mul(0.04)); cap(el, hd, g.mul(0.038), g.mul(0.035)); }
      cap(pt('headC'), pt('headC'), g.mul(0.1), g.mul(0.07));
      const um = vF.z; cap(pt('handR'), pt('handR').add(U.sunDir.xz.negate().div(max(U.sunDir.y, 0.22)).mul(g.mul(0.84))), g.mul(0.55).mul(um), g.mul(0.08));
      const sun = cov.mul(sf).mul(shadowDepth ? sunShadow(positionWorld, vec3(0, 1, 0)) : vP.w);
      // contact: soft, under the feet and body, in any light
      const blob = exp(dot(p, p).div(g.mul(g).mul(0.09)).negate()).mul(U.contact);
      const dark = max(sun, blob);
      return mix(vec3(1), U.shadowTint, dark);
    })();
    return mat;
  }

  // ---- bicycle: wheels roll, cranks turn, pedals stay level, bars steer, the whole bike leans
  function bikeMaterial() {
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); mat.name = 'people-bike'; mat.fog = false;
    const vN = varyingProperty('vec3', 'bN'), vC = varyingProperty('vec3', 'bC'), vS = varyingProperty('float', 'bS'); /* world normal; albedo (linear); sunlight 0..1 */
    mat.positionNode = Fn(() => {
      const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');
      const sk = attribute('sk', 'vec4'), pa = attribute('pa', 'vec4'), pv = attribute('ax', 'vec3');
      const part = sk.x, p = positionGeometry.toVar(), n = normalGeometry.toVar();
      const crank = iB.x.mul(Math.PI * 2), wheel = iB.y, steer = iC.x;
      const wh = eq(part, 1).add(eq(part, 2)), cr = eq(part, 3), pd = eq(part, 4).add(eq(part, 5)), fr = eq(part, 2).add(eq(part, 6));
      // wheels spin about their axles; cranks turn about the bottom bracket; pedals ride round but stay level
      p.assign(mix(p, pv.add(rotX(p.sub(pv), wheel)), wh)); n.assign(mix(n, rotX(n, wheel), wh));
      const bbv = vec3(...Bd.BIKE.bb);
      p.assign(mix(p, bbv.add(rotX(p.sub(bbv), crank)), cr)); n.assign(mix(n, rotX(n, crank), cr));
      p.assign(mix(p, bbv.add(rotX(pv.sub(bbv), crank)).add(p.sub(pv)), pd));
      // steering about the head tube (fork, bars, front wheel)
      const head = vec3(0, 0.86, 0.5);
      p.assign(mix(p, head.add(rotY(p.sub(head), steer)), fr)); n.assign(mix(n, rotY(n, steer), fr));
      const s = iB.z, local = rotZ(p, iB.w.negate()).mul(s);
      vN.assign(rotY(rotZ(n, iB.w.negate()), iA.w));
      const paint = unpack(iC.y), c = pa.x;
      vC.assign(sat(paint).mul(eq(c, 0)).add(vec3(0.02).mul(eq(c, 1))).add(vec3(0.32, 0.33, 0.35).mul(eq(c, 2))).add(vec3(0.05, 0.035, 0.03).mul(eq(c, 3))));
      vS.assign(iC.z);
      return iA.xyz.add(rotY(local, iA.w));
    })();
    mat.colorNode = Fn(() => {
      const toCam = cameraPosition.sub(positionWorld).toVar(), dist = length(toCam), V = toCam.div(max(dist, 1e-4)).toVar();
      const n0 = normalize(vN).toVar(), n = select(dot(n0, V).lessThan(0), n0.negate(), n0);
      return light(vC, n, V, dist, shadowDepth ? sunShadow(positionWorld, n) : vS, float(0.25));
    })();
    return mat;
  }

  // ---------------------------------------------------------------- meshes and instance buffers
  const group = new THREE.Group(); group.name = 'people';
  const mats = { body: personMaterial(), card: cardMaterial(), shadow: shadowMaterial(), bike: bikeMaterial() };
  function pool(geometry, material, max, name, stride = ROW) {
    const data = new Float32Array(max * stride), ib = new THREE.InstancedInterleavedBuffer(data, stride, 1); ib.setUsage(THREE.DynamicDrawUsage);
    const names = stride === ROW ? ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG', 'iH'] : ['iA', 'iB', 'iC', 'iD'];
    names.forEach((k, i) => geometry.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.name = name; mesh.visible = false;
    group.add(mesh);
    return { mesh, data, ib, max, n: 0, stride, flush() { geometry.instanceCount = this.n; mesh.visible = this.n > 0; if (this.n) { ib.clearUpdateRanges(); ib.addUpdateRange(0, this.n * stride); ib.needsUpdate = true; } } };
  }
  const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const pools = {
    face: TEMPLATES.map((t, i) => pool(geo.face[i], mats.body, 60, 'people-face-' + t.name)),
    near: TEMPLATES.map((t, i) => pool(geo.near[i], mats.body, 160, 'people-near-' + t.name)),
    mid: TEMPLATES.map((t, i) => pool(geo.mid[i], mats.body, 600, 'people-mid-' + t.name)),
    card: pool(quad(), mats.card, 2000, 'people-cards'),
    shadow: pool(quad(), mats.shadow, 2400, 'people-shadows'),
    bike: [pool(bikeGeo[0], mats.bike, 80, 'people-bikes-near', 16), pool(bikeGeo[1], mats.bike, 200, 'people-bikes-mid', 16)],
  };
  pools.shadow.mesh.renderOrder = -1;

  // ---------------------------------------------------------------- dress
  const packHex = h => h; /* sRGB hex is already r*65536 + g*256 + b */
  const colour = name => COLOURS[name] ?? COLOURS.grey;
  let W = wx();
  function dress(a, o) {
    const R = regionDress[place.region] || regionDress.neutral, E = eraDress[place.era || 'modern'] || {}, p = R.p;
    const season = seasonOf(place.season, W.temp), cool = season === 'winter' || (season !== 'summer' && rng() < 0.6), cold = season === 'winter';
    const pal = cool ? R.cool : R.warm, warm = R.warm, f = a.tpl === 1 || (a.tpl === 2 && a.girl);
    const eraPick = list => E.palette && rng() < 0.75 ? pick(rng, E.palette) : pick(rng, list);
    let L = 1 << LY.BODY;
    let top = eraPick(pal.top || warm.top), bottom = eraPick(pal.bottom || warm.bottom), shoes = pick(rng, pal.shoes || warm.shoes), coat = eraPick(pal.coat || R.cool.coat), extra = pick(rng, R.extra);
    let sleeve = cool ? 3 : rng() < (p.shortSleeve ?? 0.5) ? (f && rng() < 0.18 ? 0 : 1) : rng() < 0.25 ? 2 : 3, leg = 3, tights = 0, hoodCoat = 0;
    const SL = [0.06, 0.3, 0.72, 1.05], LG = [0.0, 0.43, 0.8, 1.05];
    if (a.child && rng() < 0.4) top = pick(rng, ['red', 'yellow', 'sky', 'pink', 'mint', 'teal', 'mustard', 'lavender']);
    // legs: shorts in summer (not for elders much), skirts and dresses
    const shortsP = (E.shortsM ?? p.shorts ?? 0.2) * (a.elder ? 0.3 : 1) * (a.child ? 1.8 : 1) * (f ? 0.6 : 1);
    if (!cool && rng() < shortsP) leg = 1;
    if (f && !a.child || (a.child && f)) {
      const dP = p.dress ?? 0.2, sP = (E.skirtF ?? (p.skirt ?? 0.2)), r = rng();
      if (r < dP && !cold) { bottom = top = pick(rng, warm.dress || warm.top); L |= 1 << LY.SKIRT; leg = 0; }
      else if (r < dP + sP) { L |= 1 << LY.SKIRT; leg = 0; }
      if (L & (1 << LY.SKIRT) && rng() < (E.longSkirtF ?? (p.longSkirt ?? 0.1) / Math.max(dP + sP, 0.1) * 1.5)) L |= 1 << LY.SKIRTLONG;
      if (L & (1 << LY.SKIRT) && cool) { tights = 1; leg = 3; }
    }
    // coats, suits, robes
    if (cool && rng() < (p.coatCool ?? 0.7)) { L |= 1 << LY.COAT; if (rng() < 0.6 || cold) L |= 1 << LY.COATLOWER; if (rng() < (cold ? 0.22 : 0.08)) L |= 1 << LY.COATLONG; sleeve = 3; }
    if (!f && !a.child && rng() < (E.suitM ?? p.suit ?? 0)) { L |= 1 << LY.COAT; coat = pick(rng, ['navy', 'charcoal', 'black', 'grey', 'brown']); bottom = coat; top = pick(rng, ['white', 'sky', 'offwhite']); leg = 3; sleeve = 3; }
    const robe = list => { L |= (1 << LY.COAT) | (1 << LY.COATLOWER) | (1 << LY.COATLONG); coat = pick(rng, list); sleeve = 3; leg = 3; L &= ~((1 << LY.SKIRT) | (1 << LY.SKIRTLONG)); };
    if (place.region === 'moroccan' && !a.child && rng() < (f ? p.djellabaF : p.djellabaM) * (cool ? 1.3 : 1)) { robe(f ? R.robeF : R.robeM); L |= 1 << LY.HOODDOWN; if (rng() < 0.45) shoes = pick(rng, ['yellow', 'tan', 'white']); }
    if (place.region === 'japanese' && season === 'summer' && hour > 16.5 && hour < 23 && rng() < (p.yukataSummerEvening ?? 0)) { robe(R.robe); sleeve = 2; shoes = pick(rng, ['beige', 'black', 'tan']); }
    if (place.region === 'onyro' && rng() < (p.robe ?? 0)) { robe(R.robe); if (rng() < p.hoodUp) { L |= 1 << LY.HOOD; hoodCoat = 1; } }
    // head: headscarves, hair, beards, hats
    { const hh = (Math.imul(a.id, 2654435761) >>> 0) / 4294967296, robeOn = (L & (1 << LY.COATLONG)) !== 0, dressOn = bottom === top && (L & (1 << LY.SKIRT));
      const collarP = (E.suitM ? 0.75 : { japanese: 0.45, mediterranean: 0.4, english: 0.3, moroccan: 0.35 }[place.region] ?? 0.32);
      if (!a.child && !robeOn && !dressOn && sleeve > 0 && (hh < collarP || (L & (1 << LY.COAT) && bottom === coat))) L |= 1 << LY.COLLAR; }
    const scarfP = f && !a.child ? (p.headscarf ?? (place.region === 'neutral' || place.region === 'english' ? 0.05 : 0.02)) : 0;
    let hairName = pickW(rng, R.hair);
    if (a.elder) hairName = rng() < 0.7 ? (rng() < 0.5 ? 'grey' : 'white') : hairName;
    if (rng() < scarfP) { L |= 1 << LY.HOOD; extra = pick(rng, R.extra); }
    else if (!(L & (1 << LY.HOOD))) {
      if (!f) { if (!(a.elder && rng() < 0.28)) L |= 1 << LY.HAIR; if (rng() < 0.05 && !a.elder) L |= 1 << LY.HAIRLONG; }
      else { const r = rng(); if (r < 0.48) L |= 1 << LY.HAIRLONG; else if (r < 0.72) L |= (1 << LY.HAIR) | (1 << LY.BUN); else L |= 1 << LY.HAIR; if (L & (1 << LY.HAIRLONG)) L |= 1 << LY.HAIR; }
    }
    if (!f && !a.child && rng() < (p.beard ?? 0.14)) L |= 1 << LY.BEARD;
    const hatP = (f ? E.hatF : E.hatM) ?? (p.hat ?? 0.03) * (season === 'summer' && hour > 10 && hour < 18 ? 1.6 : 0.4);
    if (!(L & (1 << LY.HOOD)) && rng() < hatP) { L |= 1 << LY.HAT; extra = E.palette ? pick(rng, ['black', 'brown', 'charcoal', 'beige', 'navy']) : pick(rng, ['beige', 'linen', 'white', 'navy', 'black', 'sand']); }
    else if (!(L & (1 << LY.HOOD)) && cold && rng() < (p.beanieCool ?? 0.08)) L |= 1 << LY.BEANIE;
    if (cool && rng() < (p.scarfCool ?? 0.2)) L |= 1 << LY.SCARF;
    // bags
    if (!a.child && rng() < (f ? 0.28 : 0.1)) L |= 1 << LY.BAG; else if (rng() < (p.backpack ?? 0.07) * (a.child ? 3 : 1)) L |= 1 << LY.BACKPACK;
    // rain: umbrellas (colour from the region; clear ones in Japan), or the coat's hood
    const rp = R.rain, um = Math.min(1, (rp.umbrella ?? 0.5) * K.umbrellas);
    a.wantsUmbrella = !a.child && rng() < um;
    if (a.wantsUmbrella) a.umbrellaCol = pick(rng, R.umbrella || ['black', 'navy', 'grey', 'red', 'burgundy', 'forest', 'beige']);
    else if (W.rain > 0.15 && (L & (1 << LY.COAT)) && !(L & (1 << LY.HOOD)) && rng() < (rp.hood ?? 0.2) / Math.max(1 - um, 0.2)) { L |= 1 << LY.HOOD; hoodCoat = 1; L &= ~((1 << LY.HAT) | (1 << LY.BEANIE)); }
    a.parasol = place.region === 'japanese' && f && !a.child && season === 'summer' && rng() < (p.parasolSun ?? 0);
    if (a.parasol) { a.wantsUmbrella = true; a.umbrellaCol = pick(rng, ['white', 'beige', 'black', 'navy']); }
    a.mask = L; a.sleeveI = sleeve; a.legI = leg;
    const skin = SKIN[Number(pickW(rng, Object.fromEntries(R.skin.map((w, i) => [i, w]))))];
    a.cols = [colour(top), colour(bottom), skin, HAIR[hairName] ?? HAIR.brown, colour(shoes), colour(coat), colour(extra)];
    a.style = a.tpl | (tights << 2) | (hoodCoat << 3) | (a.cyclist ? 16 : 0);
    a.bikeCol = colour(pick(rng, ['black', 'navy', 'forest', 'red', 'cream', 'sky', 'grey', 'mint', 'burgundy']));
  }

  function onSpawn(a, o) {
    a.child = !!o.child; a.girl = rng() < 0.5; a.elder = !a.child && rng() < K.elders;
    a.tpl = a.child ? 2 : rng() < 0.5 ? 0 : 1;
    const hr = K.heightRange, br = K.buildRange, jp = place.region === 'japanese' ? 0.97 : 1;
    const hgt = a.child ? 1.05 + rng() * 0.38 : (a.tpl === 0 ? 1.76 + 0.07 * hr * gauss(rng) : 1.645 + 0.065 * hr * gauss(rng)) * jp * (a.elder ? 0.985 : 1);
    a.scale = hgt / TEMPLATES[a.tpl].height;
    a.girth = Math.max(0.86, Math.min(1.45, 1 + br * (0.08 * gauss(rng) + (rng() < 0.2 ? 0.12 : 0) + (a.elder ? 0.06 : 0)) * (a.child ? 0.5 : 1)));
    a.pref = (a.child ? 1.2 : a.elder ? 0.98 : 1.28) * (1 + 0.09 * gauss(rng));
    if (place.region === 'onyro') a.pref *= 0.7;
    a.cyclist = !!o.cyclist; a.bikeScale = a.scale * Bd.restJoints(a.tpl).k;
    // a walking style (from the person's id, so nothing else about them changes): older people walk older, children bouncier
    { const hh = (Math.imul(a.id + 7, 2246822519) >>> 0) / 4294967296, W = a.elder ? { older: 7, even: 2, loose: 1 } : a.child ? { bouncy: 6, even: 3, brisk: 1 }
        : a.tpl === 1 ? { even: 2, brisk: 1.5, loose: 1, sway: 2, bouncy: 0.7, swagger: 0.3 } : { even: 2, brisk: 1.5, loose: 1.5, swagger: 1, bouncy: 0.5, sway: 0.2 };
      let tot = 0; for (const v of Object.values(W)) tot += v; let r = hh * tot, name = 'even'; for (const [k2, v] of Object.entries(W)) { r -= v; if (r <= 0) { name = k2; break; } }
      if (K.walkStyle && K.walkStyle !== 'mixed' && !a.child && Bd.STYLES.some((x) => x.name === K.walkStyle)) name = K.walkStyle; /* the walkStyle knob: everyone in one gait */
      a.gaitStyle = Bd.STYLES.findIndex(x => x.name === name); const lc = Bd.locoClips(a.gaitStyle); a.cw = lc.walk; a.cs = lc.stroll; }
    dress(a, o);
    a.sun = 1; a.lod = -1; a.born = U.time.value;
  }

  // ---------------------------------------------------------------- the crowd
  // the lower ankle while it is on the ground (the crowd turns people about it)
  const kpAt = (a, name) => { const at = (ci, ph) => { const C = CLIPS[ci], f = ph * C.frames, f0 = Math.floor(f), t = f - f0, r = rowOf(a.tpl, ci), p0 = bk.poses[r + f0 % C.frames].kp[name], p1 = bk.poses[r + (f0 + 1) % C.frames].kp[name];
      return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t]; };
    const A = at(a.clip, a.phase), Bp = a.w > 0 ? at(a.prev, a.prevPhase) : A, w = a.w, p = [(A[0] + (Bp[0] - A[0]) * w) * a.scale, (A[1] + (Bp[1] - A[1]) * w) * a.scale, (A[2] + (Bp[2] - A[2]) * w) * a.scale];
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw); return [a.x + p[0] * c + p[2] * s, a.y + p[1], a.z + p[2] * c - p[0] * s]; };
  const ankH = new Float32Array(bk.rows * 2); for (let r = 0; r < bk.rows; r++) { ankH[r * 2] = bk.poses[r].kp.ankleL[1]; ankH[r * 2 + 1] = bk.poses[r].kp.ankleR[1]; }
  const hAt = (a, ci, ph, side) => { const C = CLIPS[ci], f = ph * C.frames, f0 = Math.floor(f), t = f - f0, r = rowOf(a.tpl, ci); return ankH[(r + f0 % C.frames) * 2 + side] * (1 - t) + ankH[(r + (f0 + 1) % C.frames) * 2 + side] * t; };
  const plantedFoot = (a, turning) => {
    const hl = hAt(a, a.clip, a.phase, 0) * (1 - a.w) + (a.w > 0 ? hAt(a, a.prev, a.prevPhase, 0) * a.w : 0), hr = hAt(a, a.clip, a.phase, 1) * (1 - a.w) + (a.w > 0 ? hAt(a, a.prev, a.prevPhase, 1) * a.w : 0);
    a.plantL = hl < 0.13; a.plantR = hr < 0.13;
    if (!turning || (!a.plantL && !a.plantR)) return null;
    return kpAt(a, hl < hr ? 'ankleL' : 'ankleR');
  };
  const crowd = createCrowd({ walkable, seats, spots, rides, area, heightAt, rng, onSpawn, place: { ...place, keepLeft: !!regionDress[place.region]?.keepLeft }, knobs: K, cell: opts.cell || 1, focus: opts.focus || null, plantedFoot });
  crowd.setPlace({ ...place, keepLeft: !!regionDress[place.region]?.keepLeft }, hour, W.rain);

  // ---------------------------------------------------------------- per frame
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), camPos = new THREE.Vector3();
  let cpuMs = 0, writeMs = 0, frame = 0, counts = { face: 0, near: 0, mid: 0, card: 0, shadow: 0, bikes: 0, people: 0, inView: 0 };
  const umbClip = new Set([CLIP.walkU, CLIP.standU]);
  // a person's face right now: gaze (saccades), blink (every 3-6 s), mouth (syllables and phrases while talking), smile, brows
  const fr = x => x - Math.floor(x), ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  // Where the eyes go: the camera (camAware), the speaker or a listener in their group, a companion, what the head is turned to,
  // someone close in front, or nowhere in particular (down at a phone or a window). Eyes jump (saccades), often with a blink.
  const EYE = TEMPLATES.map(t => t.height * 0.945), pitchOf = { [CLIP.phone]: 0.49, [CLIP.browse]: 0.21, [CLIP.sit]: 0.03 };
  const eyeAt = b => [b.x, b.y + EYE[b.tpl] * b.scale * (b.state === 'act' && (b.goal?.kind === 'seat') ? 0.7 : b.goal?.kind === 'ground' ? 0.5 : 1), b.z];
  function pickEye(a, f, T) {
    const C = [], add = (t, w, dur) => w > 0 && C.push([t, w, dur]), fwd = [Math.sin(a.yaw), Math.cos(a.yaw)];
    const inFront = (x, z, lim) => { const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); return d > 0.2 && (dx * fwd[0] + dz * fwd[1]) / d > Math.cos(lim) ? d : 0; };
    const dc = inFront(camPos.x, camPos.z, 1.2); if (dc && dc < 9) add('cam', K.camAware * a.attention * 3 * (dc < 4 ? 1.5 : 1), 1 + 1.5 * fr(f.n * 0.37 + a.seed));
    const g = a.group; if (g && g.members) { if (g.speaker && g.speaker !== a) add(g.speaker, 4, 1.5 + 2 * fr(f.n * 0.61)); const o = g.members[Math.floor(fr(f.n * 0.79 + a.seed) * g.members.length)]; if (o && o !== a) add(o, g.speaker === a ? 3 : 1, 0.8 + 1.5 * fr(f.n * 0.43)); }
    if (a.leader?.alive) add(a.leader, 1.5, 1.2 + fr(f.n * 0.3)); if (a.followers?.[0]?.alive) add(a.followers[0], 1.2, 1.2);
    if (a.lookAt && a.lookAt.alive) add(a.lookAt, 2, 1.5);
    if (!g) { let best = null, bd = 5; for (const b of crowd.agents) { if (b === a || !b.alive) continue; const d = inFront(b.x, b.z, 0.9); if (d && d < bd) { bd = d; best = b; } } if (best) add(best, 1, 0.6 + fr(f.n * 0.53)); }
    add(null, 1.2, 0.7 + 1.6 * fr(f.n * 0.71 + a.seed));
    let tot = 0; for (const c of C) tot += c[1]; let r = fr(Math.sin(f.n * 12.99 + a.seed * 78.2) * 43758.5) * tot, pick = C[C.length - 1];
    for (const c of C) { r -= c[1]; if (r <= 0) { pick = c; break; } }
    const was = f.tgt; f.tgt = pick[0]; f.tT = pick[2]; f.n++;
    f.sx = (fr(Math.sin(f.n * 3.1 + a.seed * 9) * 4e4) - 0.5) * 0.5; f.sy = (fr(Math.sin(f.n * 5.7 + a.seed * 3) * 4e4) - 0.5) * 0.2 - (a.onPhone || a.goal?.kind === 'look' ? 0.22 : 0);
    if (was !== f.tgt && fr(f.n * 0.917 + a.seed) < 0.35) f.bx = T; /* a blink with the gaze shift */
    if (f.tgt === 'cam') f.camAt = T;
  }
  function faceState(a) {
    const T = U.time.value, f = a.fs || (a.fs = { t: T, n: 1, tT: 0, tgt: null, gx: 0, gy: 0, sx: 0, sy: 0, sm: 0, br: 0, ld: 0, bx: -9, camAt: -9, sur: -9 });
    const dt = Math.min(0.1, Math.max(0, T - f.t)); f.t = T;
    const sd = a.seed, h1 = fr(sd * 7.31), h2 = fr(sd * 3.77), h3 = fr(sd * 11.13), h4 = fr(sd * 5.91); /* this person's ways */
    // ---- eyes
    f.tT -= dt; if (f.tT <= 0 || (f.tgt && f.tgt !== 'cam' && !f.tgt.alive)) pickEye(a, f, T);
    let tx = f.sx, ty = f.sy;
    if (f.tgt) {
      const E = eyeAt(a), P = f.tgt === 'cam' ? [camPos.x, camPos.y, camPos.z] : eyeAt(f.tgt), dx = P[0] - E[0], dz = P[2] - E[2];
      const hy = a.hs ? a.hs.y : a.headYaw, hp = a.hs ? a.hs.p : a.headPitch, yb = Math.atan2(dx, dz) - a.yaw;
      f.relB = Math.atan2(Math.sin(yb), Math.cos(yb)); f.upB = Math.atan2(P[1] - E[1], Math.hypot(dx, dz));
      const rel = Math.atan2(Math.sin(yb - hy), Math.cos(yb - hy)), up = f.upB + hp + (pitchOf[a.clip] || 0);
      if (Math.abs(rel) < 0.75) { tx = Math.tan(Math.max(-0.42, Math.min(0.42, rel))); ty = Math.tan(Math.max(-0.29, Math.min(0.29, up))); } else f.tT = 0;
    }
    const micro = (fr(Math.sin(Math.floor(T * 2.6 + sd * 7) * 17.3 + sd) * 4e4) - 0.5) * 0.04;
    const ks = Math.min(1, dt * 22); f.gx += (tx + micro - f.gx) * ks; f.gy += (ty + micro * 0.5 - f.gy) * ks;
    // ---- blink: each person's rhythm, and with gaze shifts
    const bph = fr(T / (sd * 3 + 3) + sd), bl = Math.max(ss(0, 0.012, bph) * (1 - ss(0.016, 0.05, bph)), ss(0, 0.05, T - f.bx) * (1 - ss(0.07, 0.2, T - f.bx)));
    // ---- talking: own syllable rate, loudness, phrase and pause lengths, articulation; vowels alternate wide and round
    const talk = (a.clip === CLIP.talk ? 1 - a.w : 0) + (a.prev === CLIP.talk ? a.w : 0);
    let open = 0, shape = 0, emph = 0;
    if (talk > 0.01) {
      const rate = 3.2 + 2.6 * h3, amp = 0.55 + 0.5 * h4, artic = 0.3 + 0.7 * h2, L = 1.6 + 2.5 * h1, Pz = 0.35 + 0.9 * h3, cyc = (T + sd * 31) % (L + Pz);
      const sy = T * rate + sd * 50, si = Math.floor(sy), sp = sy - si, v = fr(Math.sin(si * 78.233 + sd * 12.9) * 43758.5), env = Math.pow(Math.sin(Math.PI * sp), 1.5);
      const on = cyc < L ? 1 : 0;
      open = talk * on * amp * (0.45 + 0.55 * v) * env;
      shape = talk * on * env * artic * (v < 0.35 ? -0.7 : v > 0.7 ? 0.35 : 0);
      emph = talk * (cyc < 0.35 ? 0.7 * h2 : 0) + talk * (h4 < 0.3 ? -0.3 : 0); /* some raise their brows at a phrase's start, some talk with a slight frown */
    }
    // ---- shared laughs in a group (everyone in it laughs at the same moment), polite smiles at the camera, concentration, the sun, surprise
    let laugh = 0;
    if (a.group && a.group.members) { const gid = a.group.id || a.group.members[0]?.id || 1, w = Math.floor(T / 7), ph = T / 7 - w;
      if (fr(Math.sin((w + gid * 13.1) * 91.7) * 43758.5) < 0.35) laugh = ss(0, 0.05, ph) * (1 - ss(0.22, 0.32, ph)) * (0.6 + 0.4 * h1); }
    const camC = f.tgt === 'cam' ? 1 : 0, camStart = ss(0, 0.1, T - f.camAt) * (1 - ss(0.4, 0.8, T - f.camAt));
    const focus = a.onPhone || a.goal?.kind === 'look' ? 1 : 0;
    const sd3 = U.sunDir.value, low = 1 - ss(0.2, 0.6, sd3.y), faceSun = Math.max(0, (Math.sin(a.yaw) * sd3.x + Math.cos(a.yaw) * sd3.z) / Math.max(Math.hypot(sd3.x, sd3.z), 1e-3));
    const squint = U.shadow.value > 0.05 ? (a.sun || 0) * low * ss(0.2, 0.7, faceSun) * 0.9 : 0;
    const dcam = Math.hypot(camPos.x - a.x, camPos.z - a.z);
    if (T - f.sur > 6 && (dcam < 1.2 || crowd.cyclists.some(c => Math.hypot(c.x - a.x, c.z - a.z) < 2.2))) f.sur = T;
    const sur = ss(0, 0.08, T - f.sur) * (1 - ss(0.5, 0.9, T - f.sur));
    const smT = h1 * 0.45 - 0.1 + (a.group && a.group.speaker !== a ? 0.15 : 0) + camC * (h2 > 0.4 ? 0.35 : 0.1) + laugh;
    const brT = -0.4 * focus - 0.3 * squint + 0.4 * camStart + sur + (talk > 0.01 ? 0 : 0);
    const ldT = -squint - 0.6 * laugh + sur;
    const ke = Math.min(1, dt * 5); f.sm += (smT - f.sm) * ke; f.br += (brT - f.br) * ke; f.ld += (ldT - f.ld) * ke;
    const smile = f.sm + shape, brow = f.br + emph, lidv = f.ld, mouth = Math.max(open, laugh * (0.3 + 0.25 * Math.sin(T * 30)) , sur * 0.3);
    const q = (v, lo, hi, n) => Math.round(Math.min(Math.max((v - lo) / (hi - lo), 0), 1) * n);
    const qs = v => Math.round(Math.min(Math.max(v, -1), 1) * 3) + 3;
    return q(f.gx, -0.45, 0.45, 15) + 16 * q(f.gy, -0.3, 0.3, 15) + 256 * q(bl, 0, 1, 7) + 2048 * q(mouth, 0, 1, 7) + 16384 * qs(smile)
      + 131072 * qs(brow) + 1048576 * qs(lidv) + 8388608 * (h4 > 0.8 ? 1 : 0);
  }
  // mid detail (painted eyes): only the blink is visible, so only the blink is worked out (gaze centred, neutral)
  function blinkOnly(a) { const T = U.time.value, sd = a.seed, bph = fr(T / (sd * 3 + 3) + sd), bl = ss(0, 0.012, bph) * (1 - ss(0.016, 0.05, bph));
    return 8 + 16 * 8 + 256 * Math.round(bl * 7) + 16384 * 3 + 131072 * 3 + 1048576 * 3; }
  const lerpN = (a, b, t) => a + (b - a) * t;
  // the swing of hems, long hair and bags: a damped spring (about 1.7 Hz) in the body's frame, driven by the body's accelerations and
  // turns, the hips' sideways sway at the stride frequency, the step bounce, and air drag that trails it back at speed
  const SKIP = {}; /* tests: switch parts of the per-frame work off to time them */
  function swingStep(a, dt) {
    const w = a.sw || (a.sw = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, pvx: a.vx, pvz: a.vz, pyaw: a.yaw });
    if (dt <= 0) return;
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), ax = (a.vx - w.pvx) / dt, az = (a.vz - w.pvz) / dt;
    const yr = Math.atan2(Math.sin(a.yaw - w.pyaw), Math.cos(a.yaw - w.pyaw)) / dt; w.pvx = a.vx; w.pvz = a.vz; w.pyaw = a.yaw;
    const aF = ax * fx + az * fz, aL = ax * fz - az * fx, sp = Math.hypot(a.vx, a.vz);
    const loco = CLIPS[a.clip].loco && !a.cyclist ? 1 : 0, om = loco ? TAU * sp / Math.max(Bd.gait(a.tpl, a.cw).S * a.scale, 0.3) : 0;
    const hip = 0.016 * om * om * Math.sin(TAU * a.phase) * loco, bounce = 0.026 * 4 * om * om * Math.cos(2 * TAU * a.phase) * loco;
    const k = 114, c = 5.3, cl = (v, m) => Math.max(-m, Math.min(m, v));
    w.vx += (-k * w.x - c * w.vx - aL - sp * yr - hip) * dt; w.x = cl(w.x + w.vx * dt, 0.08);
    w.vz += (-k * w.z - c * w.vz - aF - k * 0.011 * sp * sp) * dt; w.z = cl(w.z + w.vz * dt, 0.08);
    w.vy += (-k * 1.5 * w.y - c * w.vy - bounce * 0.3) * dt; w.y = cl(w.y + w.vy * dt, 0.03);
  }
  // heads: a sprung follow (a little overshoot) toward where the person looks; the head takes most of a big gaze shift from the eyes;
  // small drift, a tilt, listeners' nods, speakers' emphasis
  function headStep(a, dt) {
    const h = a.hs || (a.hs = { y: a.headYaw, p: a.headPitch, r: 0, vy: 0, vp: 0, vr: 0 }), T = U.time.value, sd = a.seed, f = a.fs;
    let ty = a.headYaw, tp = a.headPitch, tr = 0;
    if (f && f.relB !== undefined && f.tgt) { const rb = f.relB; if (Math.abs(rb) > 0.32) ty = Math.max(-1.1, Math.min(1.1, rb * 0.75)); if (Math.abs(f.upB) > 0.2) tp = -f.upB * 0.6; }
    const n = (k2, sp2) => Math.sin(T * sp2 + sd * k2) * 0.6 + Math.sin(T * sp2 * 2.3 + sd * k2 * 1.7) * 0.4;
    ty += 0.035 * n(11, 0.37); tp += 0.022 * n(23, 0.29); tr = 0.04 * n(31, 0.23);
    const g = a.group && a.group.members ? a.group : null;
    if (g && g.speaker !== a) { const w = Math.floor(T / 3.1 + sd * 5), ph = T / 3.1 + sd * 5 - w; if (fr(Math.sin((w + sd * 17) * 41.3) * 4e4) < 0.55) tp += 0.07 * Math.max(0, Math.sin(ph * TAU * 4)) * (ph < 0.25 ? 1 : 0); tr += 0.06 * (fr(sd * 9.7) - 0.5) * 2; }
    if (g && g.speaker === a) { tp += 0.04 * Math.max(0, Math.sin(T * 2.1 + sd * 3)) ** 3; tr += 0.03 * Math.sin(T * 0.9 + sd); }
    const om = 9, z = 0.7, st2 = (x, v, t2) => [v + (om * om * (t2 - x) - 2 * z * om * v) * dt];
    [h.vy] = st2(h.y, h.vy, ty); [h.vp] = st2(h.p, h.vp, tp); [h.vr] = st2(h.r, h.vr, tr);
    h.y += h.vy * dt; h.p += h.vp * dt; h.r += h.vr * dt;
  }
  // one person's instance row (ROW floats at arr[o]); component meanings at ROW, top of this file
  function writeRow(arr, o, a) {
    const ca = a.clip, cb = a.prev, ti = a.tpl;
    arr[o] = a.x; arr[o + 1] = a.y; arr[o + 2] = a.z; arr[o + 3] = a.yaw;
    arr[o + 4] = rowOf(ti, ca); arr[o + 5] = CLIPS[ca].frames; arr[o + 6] = a.phase; arr[o + 7] = a.w;
    arr[o + 8] = rowOf(ti, cb); arr[o + 9] = CLIPS[cb].frames; arr[o + 10] = a.prevPhase; arr[o + 11] = a.scale;
    const hd = a.lod <= 1 && a.hs ? a.hs : null, tq = hd ? Math.round(Math.max(-0.2, Math.min(0.2, hd.r)) / 0.025) : 0;
    arr[o + 12] = a.girth; arr[o + 13] = hd ? hd.y : a.headYaw; arr[o + 14] = (hd ? Math.max(-0.6, Math.min(0.6, hd.p)) : a.headPitch) + 4 * tq; arr[o + 15] = a.cyclist ? a.roll || 0 : a.lod < 2 ? faceState(a) : a.lod === 2 ? blinkOnly(a) : 0;
    const c = a.cols; arr[o + 16] = c[0]; arr[o + 17] = c[1]; arr[o + 18] = c[2]; arr[o + 19] = c[3]; arr[o + 20] = c[4]; arr[o + 21] = c[5];
    let mask = a.mask;
    const umb = a.umbrella && (umbClip.has(ca) || (umbClip.has(cb) && a.w > 0.5));
    if (umb) mask |= 1 << LY.UMBRELLA;
    if (ca === CLIP.phone || (cb === CLIP.phone && a.w > 0.5)) mask |= 1 << LY.PHONE;
    arr[o + 22] = umb ? COLOURS[a.umbrellaCol] ?? c[6] : c[6]; arr[o + 23] = mask;
    const sw = a.sw, q6 = (v, m) => Math.round((Math.max(-m, Math.min(m, v)) / m * 0.5 + 0.5) * 63), q4 = (v, m) => Math.round((Math.max(-m, Math.min(m, v)) / m * 0.5 + 0.5) * 15);
    arr[o + 28] = a.tint; arr[o + 29] = a.wetness; arr[o + 30] = a.snow; arr[o + 31] = a.seed; /* iH: the host's per-person slots */
    arr[o + 24] = a.sleeveI + 4 * a.legI + (sw ? 16 * q6(sw.x, 0.08) + 1024 * q6(sw.z, 0.08) + 65536 * q4(sw.y, 0.03) : 16 * 32 + 1024 * 32 + 65536 * 8); arr[o + 25] = a.footL || 0; arr[o + 26] = a.style + 32 * Math.round(a.sun * 31); arr[o + 27] = a.footR || 0;
  }
  function update(dt, camera) {
    const tA = performance.now(); frame++; U.time.value += dt * K.motion; const dtm = Math.min(dt, 0.1) * K.motion;
    if (shadowDepth) shadowM.value.copy(shadowLight.shadow.matrix);
    camera.updateMatrixWorld(); camPos.setFromMatrixPosition(camera.matrixWorld);
    // parasols on sunny afternoons, umbrellas in the rain (crowd.js opens them when wet)
    crowd.update(dt, { camera: camPos, motion: K.motion, fieldBudget: 2.5 });
    const tB = performance.now();
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm, undefined, revOf(camera));
    for (const p of [...pools.face, ...pools.near, ...pools.mid, pools.card, pools.shadow, ...pools.bike]) p.n = 0;
    const faceD = K.faceDist, nearD = K.nearDist, midD = K.midDist, farD = K.farDist;
    let inView = 0;
    const sunny = U.shadow.value > 0.01, list = crowd.agents;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (!a.alive) continue;
      if (a.parasol) a.umbrella = W.rain > 0.15 || (W.rain < 0.05 && hour > 9.5 && hour < 17.5);
      const dx = a.x - camPos.x, dz = a.z - camPos.z, dy = a.y + 0.9 - camPos.y, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > farD) { a.lod = -1; continue; }
      if (sunlight && ((i + frame) & 7) === 0) a.sun = sunlight(a.x, a.y + 1.2 * a.scale, a.z); /* the host's sun test, an eighth of the people per frame */
      sph.center.set(a.x, a.y + 0.9 * a.scale, a.z); sph.radius = (a.cyclist ? 1.4 : 1.25) * a.scale + 0.3;
      const vis = frustum.intersectsSphere(sph);
      if (sunny && d < farD * 0.7) { sph.radius += 4 * a.scale; if (vis || frustum.intersectsSphere(sph)) { const P = pools.shadow; if (P.n < P.max) writeRow(P.data, P.n++ * ROW, a); } }
      if (!vis) { a.lod = -1; continue; }
      inView++;
      // detail with a little hysteresis so nobody flickers between levels
      const lod = d < faceD + (a.lod === 0 ? 0.5 : 0) ? 0 : d < nearD + (a.lod === 1 ? 1 : 0) ? 1 : d < midD + (a.lod === 2 ? 2 : 0) ? 2 : 3;
      a.lod = a.lodForce >= 0 ? a.lodForce : lod; /* the host may pin a person's level (setAttributes({ lod })) */
      if (!a.cyclist && a.lod <= 2 && !SKIP.swing) { swingStep(a, dtm); if (a.lod <= 1 && !SKIP.head) headStep(a, dtm); }
      let P = a.lod === 0 ? pools.face[a.tpl] : a.lod === 1 ? pools.near[a.tpl] : a.lod === 2 ? pools.mid[a.tpl] : pools.card;
      if (P.n >= P.max && a.lod === 0) P = pools.near[a.tpl]; /* a full level spills into the next one down, so nobody vanishes */
      if (P.n >= P.max && a.lod <= 1) P = pools.mid[a.tpl];
      if (P.n >= P.max) P = pools.card;
      if (P.n < P.max) writeRow(P.data, P.n++ * ROW, a);
      if (a.cyclist && a.lod < 3) {
        // the bike instance row, 16 floats, read by bikeMaterial:
        //   iA.xyz [P] bike root on the ground, world m; iA.w [orient] heading, rad (the rider's)
        //   iB.x   phase: crank turn, 0..1 per pedal revolution; iB.y wheelAngle, rad (rolls with distance); iB.z [pscale] bike scale;
        //   iB.w   lean (roll) toward the inside of a turn, rad, about -0.35..0.35
        //   iC.x   steer: bars and front wheel about the head tube, rad; iC.y [Cd] frame paint, 24-bit packed sRGB;
        //   iC.z   sunlight 0..1 (without a shadow map); iC.w spare (0); iD.xyzw spare (0)
        const Bp = pools.bike[a.lod < 2 ? 0 : 1]; if (Bp.n < Bp.max) { const o = Bp.n++ * 16, D = Bp.data;
          D[o] = a.x; D[o + 1] = a.y; D[o + 2] = a.z; D[o + 3] = a.yaw; D[o + 4] = a.phase; D[o + 5] = a.wheel; D[o + 6] = a.bikeScale; D[o + 7] = a.roll || 0;
          D[o + 8] = a.steer || 0; D[o + 9] = a.bikeCol; D[o + 10] = a.sun; D[o + 11] = 0; }
      }
    }
    for (const p of [...pools.face, ...pools.near, ...pools.mid, pools.card, pools.shadow, ...pools.bike]) p.flush();
    counts = { face: pools.face.reduce((s, p) => s + p.n, 0), near: pools.near.reduce((s, p) => s + p.n, 0), mid: pools.mid.reduce((s, p) => s + p.n, 0), card: pools.card.n, shadow: pools.shadow.n,
      bikes: pools.bike[0].n + pools.bike[1].n, people: list.length, cyclists: crowd.cyclists.length, inView };
    const tC = performance.now(); writeMs = writeMs * 0.9 + (tC - tB) * 0.1; cpuMs = cpuMs * 0.9 + (tC - tA) * 0.1;
  }

  // ---------------------------------------------------------------- set
  function applyLook() { U.rim.value = K.rim; U.pastel.value = K.pastel; U.glow.value = K.glow; U.colour.value = K.colour; U.shadow.value = K.shadow * sunVis; U.contact.value = K.contact; }
  let sunVis = 1;
  function set(s0 = {}) {
    let redress = false;
    /* the knob index's flat keys (people-presets.js PEOPLE_SCHEMA): a preset, then region, kind, season, era and rain on top of it */
    const s = { ...s0 }, pr = s0.preset ? presets[s0.preset] : null;
    if (pr) { Object.assign(s, { ...pr.knobs, ...s0 }); s.place = { ...pr.place, ...(s.place ?? {}) }; if (s0.time == null) s.time = pr.time; if (s0.weather === undefined && s0.rain == null) s.weather = pr.weather; s.repopulate = true; }
    const flat = Object.fromEntries(['region', 'kind', 'season', 'era'].filter((k) => s0[k] != null).map((k) => [k, s0[k]])); if (Object.keys(flat).length) s.place = { ...(s.place ?? {}), ...flat };
    if (s0.rain != null) s.weather = { ...(typeof s.weather === 'object' && s.weather && !s.weather.s ? s.weather : {}), rain: s0.rain };
    for (const [k, v] of Object.entries(s)) if (k in knobDefs) K[k] = v;
    if (s0.walkStyle != null) s.repopulate = true;
    if (s.place) { const np = { ...place, ...(typeof s.place === 'string' ? presets[s.place]?.place : s.place) }; redress = np.region !== place.region || np.season !== place.season || np.era !== place.era; place = np; }
    if (s.time != null) hour = hourOf(s.time);
    if (s.focus !== undefined) crowd.setFocus(s.focus);
    if (s.weather !== undefined) weatherIn = s.weather;
    W = wx(); U.wet.value = Math.min(1, W.rain * 1.5);
    if (s.sun) {
      const S = s.sun;
      if (S.dir) U.sunDir.value.copy(S.dir).normalize(); if (S.colour) U.sunColor.value.copy(S.colour); if (S.sky) U.skyColor.value.copy(S.sky);
      if (S.ground) U.groundColor.value.copy(S.ground); if (S.haze) U.hazeColor.value.copy(S.haze); if (S.hazeDensity != null) U.hazeDensity.value = S.hazeDensity;
      if (S.shadowTint) U.shadowTint.value.copy(S.shadowTint); if (S.visibility != null) sunVis = S.visibility;
    }
    applyLook();
    crowd.setPlace({ ...place, keepLeft: !!regionDress[place.region]?.keepLeft }, hour, W.rain);
    if (redress || s.repopulate) repopulate();
  }
  function repopulate(n = null) { crowd.clear(); crowd.populate(n ?? crowd.targetCount()); }

  // ---------------------------------------------------------------- measure: GPU ms by ablation (all, and per part), CPU ms
  async function measure(n = 30, { rounds = 5, camera = null } = {}) {
    let scene = group; while (scene.parent) scene = scene.parent;
    const cam = camera || measure.camera; if (!cam) throw new Error('measure needs { camera } or a prior update');
    const device = renderer.backend.device, idle = () => device.queue.onSubmittedWorkDone();
    const parts = { face: pools.face.map(p => p.mesh), near: pools.near.map(p => p.mesh), mid: pools.mid.map(p => p.mesh), card: [pools.card.mesh], shadow: [pools.shadow.mesh], bike: pools.bike.map(p => p.mesh) };
    const vis0 = new Map(); group.traverse(o => { if (o.isMesh) vis0.set(o, o.visible); });
    const show = on => { for (const [o, v] of vis0) o.visible = v && (on === true || (on && on.includes(o))); };
    const batch = async on => { show(on); for (let i = 0; i < 3; i++) renderer.render(scene, cam); await idle(); const t = performance.now(); for (let i = 0; i < n; i++) renderer.render(scene, cam); await idle(); return (performance.now() - t) / n; };
    const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
    const pair = async on => { const d = []; for (let r = 0; r < rounds; r++) { const res = {}; for (const v of r % 2 ? ['off', 'on'] : ['on', 'off']) res[v] = await batch(v === 'on' ? on : false); d.push(res.on - res.off); } return med(d); };
    await batch(true); await batch(false);
    const all = await pair(true), by = {};
    for (const [k, list] of Object.entries(parts)) by[k] = list.some(m => vis0.get(m)) ? await pair(list) : 0;
    show(true);
    const tc = performance.now(); for (let i = 0; i < n; i++) update(1 / 60, cam); const cpu = (performance.now() - tc) / n;
    const vertsDrawn = pools.face.reduce((s, p, i) => s + p.n * verts.face[i], 0) + pools.near.reduce((s, p, i) => s + p.n * verts.near[i], 0) + pools.mid.reduce((s, p, i) => s + p.n * verts.mid[i], 0) + counts.card * 4 + counts.shadow * 4;
    return { gpuMs: all, byPart: by, cpuMs: cpu, crowdMs: crowd.cpuMs, writeMs, counts: { ...counts }, vertsDrawn, draws: draws(), fieldMs: crowd.nav.computeMs,
      method: 'GPU: wall clock to queue idle, people shown vs hidden (all, then each part alone), median of rounds (an upper bound); CPU: update() at 1/60 s' };
  }
  function draws() { let k = 0; group.traverse(o => { if (o.isMesh && o.visible && o.geometry.instanceCount > 0) k++; }); return k; }


  // ---------------------------------------------------------------- per-person attributes for the host (ATTRIBUTES.md)
  // getAttributes(person) reads them by standard name; setAttributes(person, { tint, wetness, snow, seed, attention, lod }) writes
  // the settable ones. person = an agent (people.crowd.agents) or its id. Defaults change nothing.
  const agentOf = p => typeof p === 'object' ? p : crowd.agents.find(a => a.id === p && a.alive);
  const toByte = v => Math.max(0, Math.min(255, Math.round(v * 128)));
  function getAttributes(p) {
    const a = agentOf(p); if (!a) return null;
    const t = a.tint;
    return { id: a.id, P: [a.x, a.y, a.z], v: [a.vx, 0, a.vz], orient: a.yaw, pscale: a.scale, seed: a.seed,
      age: U.time.value - a.born, ageGroup: a.child ? 'child' : a.elder ? 'elder' : 'adult',
      tint: [(t >> 16 & 255) / 128, (t >> 8 & 255) / 128, (t & 255) / 128], wetness: a.wetness, snow: a.snow, attention: a.attention,
      lod: a.lod, lodPinned: a.lodForce >= 0, inView: a.lod >= 0, Cd: a.cols ? [...a.cols] : null, layers: a.mask, girth: a.girth };
  }
  function setAttributes(p, s0 = {}) {
    const a = agentOf(p); if (!a) return false;
    /* any name the attribute registry knows is read as its canonical name */
    const s = {}; for (const [k, v] of Object.entries(s0)) s[resolveAttr(k) ?? k] = v;
    if (s.tint != null) { const t = typeof s.tint === 'number' ? [s.tint, s.tint, s.tint] : s.tint.isColor ? [s.tint.r, s.tint.g, s.tint.b] : s.tint;
      a.tint = toByte(t[0]) * 65536 + toByte(t[1]) * 256 + toByte(t[2]); }
    if (s.wetness != null) a.wetness = Math.max(0, Math.min(1, s.wetness));
    if (s.snow != null) a.snow = Math.max(0, Math.min(1, s.snow));
    if (s.seed != null) a.seed = s.seed; /* the face clock: blinks, glances, speech rhythm */
    if (s.attention != null) a.attention = Math.max(0, s.attention); /* how readily they look at the camera (x camAware) */
    if (s.lod !== undefined) a.lodForce = s.lod == null || s.lod < 0 ? -1 : Math.min(3, Math.floor(s.lod)); /* null = automatic */
    return true;
  }

  applyLook();
  repopulate();
  const upd = update;
  return {
    group, crowd, uniforms: U, knobs: K, pools, verts, mats, animTex, bake: bk,
    // where a keypoint of a person is in the world right now (blended as the shader blends it, toes with the foot lock), for tests
    keypoint(a, name) {
      const at = (ci, ph, nm) => { const C = CLIPS[ci], f = ph * C.frames, f0 = Math.floor(f), t = f - f0, r = rowOf(a.tpl, ci);
        const p0 = bk.poses[r + f0 % C.frames].kp[nm], p1 = bk.poses[r + (f0 + 1) % C.frames].kp[nm]; return [0, 1, 2].map(i => p0[i] + (p1[i] - p0[i]) * t); };
      const pos = nm => { const A = at(a.clip, a.phase, nm), Bp = at(a.prev, a.prevPhase, nm); return A.map((v, i) => (v + (Bp[i] - v) * a.w) * a.scale); };
      let p = pos(name);
      const off = name === 'toeL' ? a.footL || 0 : name === 'toeR' ? a.footR || 0 : 0;
      if (off) { const an = pos(name === 'toeL' ? 'ankleL' : 'ankleR'), dx = p[0] - an[0], dz = p[2] - an[2], c = Math.cos(off), s = Math.sin(off); p = [an[0] + dx * c + dz * s, p[1], an[2] + dz * c - dx * s]; }
      const c = Math.cos(a.yaw), s = Math.sin(a.yaw); return [a.x + p[0] * c + p[2] * s, a.y + p[1], a.z + p[2] * c - p[0] * s];
    },
    reseed(n) { rnd = rngOf(n); }, skip: SKIP, getAttributes, setAttributes,
    set, update(dt, camera) { measure.camera = camera; upd(dt, camera); },
    measure, repopulate, draws, autoName: () => autoName({ place, time: hour, weather: W, knobs: K }),
    get counts() { return counts; }, get cpuMs() { return cpuMs; }, get place() { return place; }, get hour() { return hour; }, get weather() { return W; },
    timings: { bakeMs, buildMs },
    dispose() { for (const p of [...pools.face, ...pools.near, ...pools.mid, pools.card, pools.shadow, ...pools.bike]) p.mesh.geometry.dispose(); for (const m of Object.values(mats)) m.dispose(); animTex.dispose(); group.removeFromParent(); crowd.clear(); },
  };
}
