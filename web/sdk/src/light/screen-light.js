/* they come back one at a time */
// screen-light.js: the camera's screen-space light. ao.js, contact-shadows.js, bounce.js, screen-utils.js; methods: Jimenez 2016 GTAO in XeGTAO's slice form, Bend Studio's screen-space shadows, Ritschel 2009 screen-space bounce; three.js GTAONode/SSSNode/SSGINode read for interfaces, MIT). const SL = createScreenLight({ THREE, TSL, renderer, scene, camera, sun, over, knobs }) over: atmosphere.js depthOnlyPass's override material (our shared depth shader; cut-outs keep their own, so leaf cards are cut in the pre-pass too) SL.update() before the frame: the depth and normal pre-pass, then AO, contact shadows and bounce into their targets (AO and bounce average while nothing moves, then stop; the pre-pass stops with them) SL.aoNode, SL.giNode for builtinGIContext (AO darkens the sky's and ambient light only, never the sun; bounce adds to the indirect diffuse) SL.contactNode multiplies the sun's light only (chained into the renderer's getShadow, clouds.js cloudShadowContext's way) SL.set({ ao, contact, bounce, enabled }), SL.knobs, SL.frame, SL.ran, SL.dispose() emission: the main pass's emissive target (atmosphere.js sets the MRT); glowing surfaces then light their neighbours by bounce.glow, apart from the lit bounce Why: three's GTAO multiplied the WHOLE picture after the frame, sunlit crests too, and drew dark rims round silhouettes against the sky; here sky samples and anything more than `thickness` in front or behind never occlude, sky pixels stay 1, the half-size trace comes back to full size by a depth-aware filter, and the sun's light is untouched. Bounce brings the grass's green into the shade the hemisphere fill left grey.

import { depthTexture } from '../speed/depth-mode.js';
import { notSkyDepth } from '../speed/depth-mode.js';
export const SCREEN_LIGHT_KNOBS = {
  ao: {
    radius: { type: 'number', default: 1.2, min: 0.1, max: 6, group: 'light', tier: 'more', words: ['contact shade', 'occlusion', 'crevices'], desc: 'How far around each point the shade from nearby things reaches, in metres: small for crevices, large for whole hollows' },
    strength: { type: 'number', default: 1.2, min: 0, max: 3, group: 'light', tier: 'essential', words: ['shade depth', 'ambient occlusion', 'deep shadows'], desc: 'How strongly hidden places lose the sky\'s light (1 is physical)' },
    thickness: { type: 'number', default: 1, min: 0.05, max: 6, group: 'light', tier: 'expert', words: ['halo', 'outline'], desc: 'How deep anything seen is taken to be, in metres; stops a near branch from shading the hill behind it' },
    directions: { type: 'integer', default: 2, min: 1, max: 4, group: 'light', tier: 'expert', words: ['quality'], desc: 'Slices round each pixel a frame; less noise with more, and with frames averaged while still' },
    steps: { type: 'integer', default: 6, min: 2, max: 12, group: 'light', tier: 'expert', words: ['quality'], desc: 'Depth taps along each slice; more catches thin occluders' },
    maxScreenRadius: { type: 'number', default: 0.12, min: 0.02, max: 0.3, group: 'light', tier: 'expert', words: ['speed'], desc: 'Largest search radius as a share of the screen height' },
    maxDistance: { type: 'number', default: 300, min: 20, max: 1500, group: 'light', tier: 'more', words: ['far land', 'distance'], desc: 'Camera distance in metres by which the shade has faded out; far land keeps its sky light' },
    resolution: { type: 'number', default: 0.5, min: 0.5, max: 1, step: 0.5, group: 'light', tier: 'expert', rebuild: true, words: ['speed', 'quality'], desc: 'The size the shade is traced at (0.5 is half each way), filtered back to full by depth' },
    accumulate: { type: 'integer', default: 24, min: 1, max: 64, group: 'light', tier: 'expert', words: ['still', 'noise'], desc: 'Frames averaged while nothing moves; then the pass rests until something does' },
  },
  contact: {
    length: { type: 'number', default: 0.5, min: 0.05, max: 3, group: 'light', tier: 'more', words: ['contact shadows', 'grounding', 'feet'], desc: 'How far toward the sun each point looks for a blocker, in metres; longer shadows are the shadow map\'s' },
    steps: { type: 'integer', default: 12, min: 4, max: 32, group: 'light', tier: 'expert', words: ['quality'], desc: 'Depth taps along that ray; fewer may step over thin blades' },
    thickness: { type: 'number', default: 0.12, min: 0.01, max: 1, group: 'light', tier: 'expert', words: ['halo', 'leak'], desc: 'How thick anything seen is taken to be, in metres; too high floats halos, too low leaks light' },
    strength: { type: 'number', default: 1, min: 0, max: 1, group: 'light', tier: 'more', words: ['contact shadows'], desc: 'How much sunlight a contact shadow takes away' },
    softness: { type: 'number', default: 0.6, min: 0, max: 1, group: 'light', tier: 'expert', words: ['soft shadows'], desc: 'How much the shadow fades toward the ray\'s far end, darkest at the touch' },
    fadeDistance: { type: 'number', default: 60, min: 5, max: 300, group: 'light', tier: 'expert', words: ['distance'], desc: 'Camera distance in metres by which contact shadows have faded out' },
  },
  bounce: {
    strength: { type: 'number', default: 1, min: 0, max: 4, group: 'light', tier: 'essential', words: ['bounce light', 'fill', 'glow', 'alive'], desc: 'How much light thrown back off sunlit grass, walls and leaves fills the shade (1 is physical, more for a dreamlike glow)' },
    saturation: { type: 'number', default: 1, min: 0, max: 2.5, group: 'light', tier: 'more', words: ['colour bleed', 'green shade', 'warm walls'], desc: 'The bounce\'s colour: 0 grey, 1 true, above 1 the grass\'s green and the walls\' warmth carried further' },
    rays: { type: 'integer', default: 4, min: 1, max: 12, group: 'light', tier: 'expert', words: ['quality'], desc: 'Rays per traced pixel a frame' },
    steps: { type: 'integer', default: 10, min: 4, max: 24, group: 'light', tier: 'expert', words: ['quality'], desc: 'Depth taps along each ray' },
    maxDistance: { type: 'number', default: 6, min: 0.5, max: 40, group: 'light', tier: 'more', words: ['reach'], desc: 'How far bounced light is gathered from, in metres' },
    thickness: { type: 'number', default: 0.6, min: 0.05, max: 4, group: 'light', tier: 'expert', words: ['leak'], desc: 'Assumed depth of surfaces a ray can hit, in metres' },
    groundBounce: { type: 'number', default: 1, min: 0, max: 3, group: 'light', tier: 'more', words: ['ground bounce'], desc: 'Light from the ground for downward rays that leave the screen' },
    groundColor: { type: 'color', default: '#5d6b36', group: 'light', tier: 'more', words: ['ground colour'], desc: 'The ground\'s average colour for that off-screen bounce (the photo\'s lit ground when the scene has one)' },
    glow: { type: 'number', default: 1, min: 0, max: 8, group: 'light', tier: 'essential', words: ['glow light', 'glowing coral', 'glow lights the rock', 'luminous'], desc: 'How much light glowing things (coral, fronds, tips, cave carpets) throw on the rock and plants around them; 0 none, 1 physical' },
    maxGlow: { type: 'number', default: 40, min: 1, max: 200, group: 'light', tier: 'expert', words: ['glow sparkles'], desc: 'Brightest glow one hit may bring back' },
    maxRadiance: { type: 'number', default: 6, min: 1, max: 50, group: 'light', tier: 'expert', words: ['sparkles'], desc: 'Brightest value one hit may bring back' },
    resolution: { type: 'number', default: 0.5, min: 0.25, max: 1, step: 0.25, group: 'light', tier: 'expert', rebuild: true, words: ['speed'], desc: 'The size the bounce is traced at, filtered back to full by depth' },
    denoise: { type: 'boolean', default: false, group: 'light', tier: 'expert', words: ['noise', 'grain', 'moving'], desc: 'While the camera moves, clean the bounce with the denoiser (SVGF: temporal and variance-guided, denoise/denoiser.js); still views average instead. Off by default: on a shared card it cost about 12 ms a moving frame at 1280x720 (rAF median 32.9 against 20.7)' },
    accumulate: { type: 'integer', default: 48, min: 1, max: 128, group: 'light', tier: 'expert', words: ['still', 'noise'], desc: 'Frames averaged while nothing moves' },
  },
};
const defaults = (K, given = {}) => { const o = {}; for (const k in K) o[k] = given[k] ?? K[k].default; return o; };

import { createStillTracker, createContactRest } from './still-key.js';
import { finNode } from './finite.js';
import { lightLedger } from '../speed/light-admit.js';   /* the pre-pass's caster draws count in the frame's shadow caps */
import { loopEnd } from '../speed/gpu-bounds.js';   /* a loop whose end comes from a uniform stops at a constant (loopEnd), so a garbage count never hangs the card */
/* targets, quads, view-position reconstruction, the depth-aware upsample and the still-view accumulator */
function screenUtils({ THREE, TSL, renderer }) {
  const { Fn, vec2, vec4, float, texture, uv, uniform, If, exp, abs, mix, getViewPosition, screenCoordinate, interleavedGradientNoise } = TSL;
  const makeRT = (format = THREE.RGBAFormat, type = THREE.HalfFloatType) => new THREE.RenderTarget(1, 1, { format, type, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false });
  const makeQuad = (fragmentNode, name) => { const m = new THREE.NodeMaterial(); m.name = name; m.fragmentNode = fragmentNode; m.depthTest = false; m.depthWrite = false; const quad = new THREE.QuadMesh(m); quad.name = name; return { material: m, render(rt) { renderer.setRenderTarget(rt); quad.render(renderer); } }; };
  const _c = new THREE.Color();
  const clearRT = (rt, r, g, b, a) => { const pa = renderer.getClearAlpha(), prt = renderer.getRenderTarget(); renderer.getClearColor(_c); const pc = _c.clone(); renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(r, g, b), a); renderer.clear(true, false, false); renderer.setClearColor(pc, pa); renderer.setRenderTarget(prt); };
  const U = { proj: uniform(new THREE.Matrix4()), projInv: uniform(new THREE.Matrix4()), view: uniform(new THREE.Matrix4()), viewInv: uniform(new THREE.Matrix4()), prevViewProj: uniform(new THREE.Matrix4()), frame: uniform(0) };
  const viewPos = (depthTex, coord) => getViewPosition(coord, depthTex.sample(coord).r, U.projInv);
  const noise = (seed = 0) => interleavedGradientNoise(screenCoordinate.xy.add(float(U.frame).mul(5.588238).add(seed)));
  // joint bilateral upsample: each full-size pixel takes the low-size neighbours weighted by closeness and by depth; sky and pixels with no depth match get `neutral` (no rim)
  const bilateral = (lowTex, depthTex, lowSize, neutral, radius = 2, depthTol = 0.04) => Fn(() => {
    const coord = uv(), d = depthTex.sample(coord).r, out = vec4(...neutral).toVar();
    If(notSkyDepth(TSL, d, 0, renderer), () => {
      const z0 = getViewPosition(coord, d, U.projInv).z.negate().toVar(), base = coord.mul(lowSize).sub(0.5).floor().toVar(), sum = vec4(0).toVar(), wsum = float(0).toVar();
      for (let y = -radius + 1; y <= radius; y++) for (let x = -radius + 1; x <= radius; x++) {
        const tc = base.add(vec2(x, y)).add(0.5).div(lowSize), s = lowTex.sample(tc), p = tc.mul(lowSize).sub(coord.mul(lowSize));
        const ws = exp(p.dot(p).mul(-0.5 / (0.36 * radius * radius))), r = abs(s.a.sub(z0)).div(z0.mul(depthTol)), w = ws.mul(exp(r.mul(r).negate())).toVar();
        sum.addAssign(s.mul(w)); wsum.addAssign(w);
      }
      If(wsum.greaterThan(1e-4), () => { out.assign(vec4(sum.rgb.div(wsum), z0)); });
    });
    return out;
  })();
  const accumulator = (name, srcRT) => {
    const acc = makeRT(), tmp = makeRT(), weight = uniform(1);
    const qMix = makeQuad(Fn(() => mix(texture(acc.texture).sample(uv()), texture(srcRT.texture).sample(uv()), weight))(), name + '-accumulate');
    const qCopy = makeQuad(Fn(() => texture(tmp.texture).sample(uv()))(), name + '-accumulate-copy');
    return { target: acc, node: texture(acc.texture), frames: 0,
      setSize(w, h) { acc.setSize(w, h); tmp.setSize(w, h); this.frames = 0; },
      push(still, maxFrames) { if (!still || this.frames === 0) this.frames = 1; else if (this.frames >= maxFrames) return; else this.frames++; weight.value = 1 / this.frames; qMix.render(tmp); qCopy.render(acc); },
      converged(maxFrames, still) { return still && this.frames >= maxFrames; },
      clear(r, g, b, a) { clearRT(acc, r, g, b, a); this.frames = 0; },
      dispose() { acc.dispose(); tmp.dispose(); qMix.material.dispose(); qCopy.material.dispose(); } };
  };
  return { makeRT, makeQuad, clearRT, U, viewPos, noise, bilateral, accumulator };
}

function createAO(S, knobs) {
  const { THREE, TSL, utils } = S;
  const { Fn, vec2, vec3, vec4, float, int, uniform, texture, uv, If, Loop, max, min, clamp, mix, smoothstep, cos, sin, acos, abs, dot, cross, normalize, PI, HALF_PI } = TSL;
  const K = defaults(SCREEN_LIGHT_KNOBS.ao, knobs);
  const U = { radius: uniform(0), thickness: uniform(0), dirs: uniform(int(0)), steps: uniform(int(0)), maxR: uniform(0), maxD: uniform(0), size: uniform(new THREE.Vector2(1, 1)) };
  const push = () => { U.radius.value = K.radius; U.thickness.value = K.thickness; U.dirs.value = Math.round(K.directions); U.steps.value = Math.round(K.steps); U.maxR.value = K.maxScreenRadius; U.maxD.value = K.maxDistance; };
  push();
  // low (traced), full and acc: .x visibility 0..1 (sky 1), .w view distance (the low target marks sky 1e6)
  const low = utils.makeRT(), full = utils.makeRT(THREE.RGBAFormat, THREE.HalfFloatType), acc = utils.accumulator('ao', full);
  const depth = texture(S.depthTexture), normal = texture(S.normalTexture);
  const gtao = Fn(() => {
    const coord = uv(), d = depth.sample(coord).r, out = vec4(1, 0, 0, 1e6).toVar();
    If(notSkyDepth(TSL, d), () => {
      const P = utils.viewPos(depth, coord).toVar(), dist = P.z.negate().toVar(); out.assign(vec4(1, 0, 0, dist));
      If(dist.lessThan(U.maxD), () => {
        const N = normalize(normal.sample(coord).xyz).toVar(), V = normalize(P.negate()).toVar();
        const projY = utils.U.proj.element(1).element(1), rUV = min(U.radius.mul(projY).mul(0.5).div(dist), U.maxR).toVar(), aspect = U.size.x.div(U.size.y);
        const n0 = utils.noise(0), n1 = utils.noise(17.3);
        const falloffRange = U.radius.mul(0.615), falloffFrom = U.radius.mul(1 - 0.615), fMul = float(-1).div(falloffRange), fAdd = falloffFrom.div(falloffRange).add(1);
        const vis = float(0).toVar();
        Loop({ start: int(0), end: loopEnd(U.dirs, 32), type: 'int', condition: '<' }, ({ i }) => {
          const phi = float(i).add(n0).div(float(U.dirs)).mul(PI), omega = vec2(cos(phi), sin(phi)).toVar(), dirV = vec3(omega, 0);
          const ortho = dirV.sub(V.mul(dot(dirV, V))).toVar(), axis = normalize(cross(ortho, V)).toVar(), projN = N.sub(axis.mul(dot(N, axis))).toVar(), projLen = projN.length().max(1e-4).toVar();
          const signN = dot(ortho, projN).greaterThanEqual(0).select(float(1), float(-1)), cosN = clamp(dot(projN, V).div(projLen), 0, 1), n = signN.mul(acos(cosN)).toVar();
          const low0 = cos(n.add(HALF_PI)), low1 = cos(n.sub(HALF_PI)), hc0 = low0.toVar(), hc1 = low1.toVar();
          const offUV = vec2(omega.x.div(aspect), omega.y.negate()).mul(rUV).toVar();
          Loop({ start: int(0), end: loopEnd(U.steps, 64), type: 'int', condition: '<' }, ({ i: j }) => {
            const s = float(j).add(n1).add(0.15).div(float(U.steps)), o = offUV.mul(s.mul(s)).add(offUV.normalize().div(U.size).mul(1.5));
            for (const [sgn, hc, lowC] of [[1, hc0, low0], [-1, hc1, low1]]) {
              const tc = coord.add(o.mul(sgn)), sd = depth.sample(tc).r, Sp = utils.viewPos(depth, tc), delta = Sp.sub(P), len = delta.length().max(1e-4), shc = dot(delta.div(len), V), w = clamp(len.mul(fMul).add(fAdd), 0, 1);
              const ok = notSkyDepth(TSL, sd).and(abs(delta.z).lessThan(U.thickness.mul(dist.mul(0.01).add(1)))).and(tc.x.greaterThan(0)).and(tc.x.lessThan(1)).and(tc.y.greaterThan(0)).and(tc.y.lessThan(1));
              hc.assign(ok.select(max(hc, mix(lowC, shc, w)), hc));
            }
          });
          const h0 = n.add(clamp(acos(clamp(hc1, -1, 1)).negate().sub(n), HALF_PI.negate(), HALF_PI)), h1 = n.add(clamp(acos(clamp(hc0, -1, 1)).sub(n), HALF_PI.negate(), HALF_PI)), sinN = sin(n);
          const a0 = cosN.add(h0.mul(2).mul(sinN)).sub(cos(h0.mul(2).sub(n))).mul(0.25), a1 = cosN.add(h1.mul(2).mul(sinN)).sub(cos(h1.mul(2).sub(n))).mul(0.25);
          vis.addAssign(projLen.mul(a0.add(a1)));
        });
        const v = clamp(vis.div(float(U.dirs)), 0, 1);
        out.assign(vec4(mix(v, float(1), smoothstep(U.maxD.mul(0.7), U.maxD, dist)), 0, 0, dist));
      });
    });
    return out;
  });
  const qTrace = utils.makeQuad(gtao(), 'ao-gtao'), qResolve = utils.makeQuad(utils.bilateral(texture(low.texture), depth, U.size, [1, 0, 0, 1], 2, 0.05), 'ao-resolve');
  const strength = uniform(K.strength), on = uniform(1);
  return { name: 'ao', knobs: K, acc,
    node: (screenUV) => mix(float(1), acc.node.sample(screenUV).r.pow(strength), on),
    setSize(w, h) { low.setSize(Math.max(1, Math.round(w * K.resolution)), Math.max(1, Math.round(h * K.resolution))); full.setSize(w, h); acc.setSize(w, h); U.size.value.set(low.width, low.height); this._size = [w, h]; },
    set(k = {}) { let rs = false; for (const key in k) if (key in K) { if (key === 'resolution' && k[key] !== K.resolution) rs = true; K[key] = k[key]; } push(); strength.value = K.strength; if (rs && this._size) this.setSize(...this._size); },
    setOn(v) { on.value = v ? 1 : 0; },
    render(frame) { if (acc.converged(K.accumulate, frame.still)) return false; qTrace.render(low); qResolve.render(full); acc.push(frame.still, K.accumulate); return true; },
    clear() { acc.clear(1, 0, 0, 1); },
    dispose() { low.dispose(); full.dispose(); acc.dispose(); qTrace.material.dispose(); qResolve.material.dispose(); } };
}

function createContact(S, knobs) {
  const { THREE, TSL, utils } = S;
  const { Fn, vec4, float, int, uniform, texture, uv, If, Loop, max, mix, smoothstep, getScreenPosition } = TSL;
  const K = defaults(SCREEN_LIGHT_KNOBS.contact, knobs);
  const U = { length: uniform(0), steps: uniform(int(0)), thickness: uniform(0), strength: uniform(0), softness: uniform(0), fade: uniform(0), sunView: uniform(new THREE.Vector3()) };
  const push = () => { U.length.value = K.length; U.steps.value = Math.round(K.steps); U.thickness.value = K.thickness; U.strength.value = K.strength; U.softness.value = K.softness; U.fade.value = K.fadeDistance; };
  push();
  /*
 * scale < 1 marches at that share of the resolution (the pre-pass too, createScreenLight) into an RG target (lit, view z), and the shading reads it back with a depth-aware
 * four-tap upsample against its own view depth, so no shadow bleeds across a silhouette
 */
  const scale = S.contactScale ?? 1, half = scale < 1;
  const rt = half ? utils.makeRT(THREE.RGFormat, THREE.HalfFloatType) : utils.makeRT(THREE.RedFormat, THREE.UnsignedByteType), depth = texture(S.depthTexture), normal = texture(S.normalTexture), texel = uniform(new THREE.Vector2(1, 1));
  const march = Fn(() => {
    const coord = uv(), d = depth.sample(coord).r, lit = float(1).toVar(), vz = float(-1e6).toVar();
    If(notSkyDepth(TSL, d), () => {
      const P = utils.viewPos(depth, coord).toVar(), dist = P.z.negate(); vz.assign(P.z);
      If(dist.lessThan(U.fade), () => {
        const L = U.sunView, jitter = TSL.interleavedGradientNoise(TSL.screenCoordinate.xy), N = normal.sample(coord).xyz;
        const start = P.add(N.mul(dist.mul(0.004).add(0.012))).add(L.mul(dist.mul(0.002).add(0.006))).toVar(), occ = float(0).toVar();
        const thick = U.thickness.mul(dist.mul(0.02).add(1)).toVar(), minGap = max(float(0.015), dist.mul(0.004)).toVar();
        Loop({ start: int(0), end: loopEnd(U.steps, 64), type: 'int', condition: '<' }, ({ i }) => {
          const t = float(i).add(jitter).div(float(U.steps)).toVar(), Q = start.add(L.mul(t.mul(U.length))), q = getScreenPosition(Q, utils.U.proj).toVar();
          const inside = q.x.greaterThan(0).and(q.x.lessThan(1)).and(q.y.greaterThan(0)).and(q.y.lessThan(1)), delta = utils.viewPos(depth, q).z.sub(Q.z);
          occ.assign(max(occ, inside.and(delta.greaterThan(minGap)).and(delta.lessThan(thick)).select(float(1).sub(t.mul(U.softness)), float(0))));
        });
        lit.assign(float(1).sub(occ.mul(U.strength).mul(float(1).sub(smoothstep(U.fade.mul(0.6), U.fade, dist)))));
      });
    });
    return vec4(lit, vz, 0, 1);
  });
  const quad = utils.makeQuad(march(), 'contact-shadows'), on = uniform(1);
  const upsample = (screenUV) => { const T = texture(rt.texture), zr = TSL.positionView.z, base = screenUV.div(texel).sub(0.5).floor().add(0.5).mul(texel); let sw = float(1e-4), sl = float(1e-4);
    for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const s = T.sample(base.add(TSL.vec2(ox, oy).mul(texel))), w = float(1).div(TSL.abs(s.g.sub(zr)).add(zr.negate().mul(0.01)).add(0.02)); sw = sw.add(w); sl = sl.add(w.mul(s.r)); }
    return sl.div(sw); };
  return { name: 'contact', knobs: K,
    node: (screenUV) => mix(float(1), half ? upsample(screenUV) : texture(rt.texture, screenUV).r, on),
    setSize(w, h) { const a = Math.max(1, Math.round(w * scale)), b = Math.max(1, Math.round(h * scale)); rt.setSize(a, b); texel.value.set(1 / a, 1 / b); },
    set(k = {}) { for (const key in k) if (key in K) K[key] = k[key]; push(); },
    setOn(v) { on.value = v ? 1 : 0; },
    render(frame) { U.sunView.value.copy(frame.sunDirView); quad.render(rt); return true; },
    clear() { utils.clearRT(rt, 1, 0, 0, 1); },
    dispose() { rt.dispose(); quad.material.dispose(); } };
}

function createBounce(S, knobs) {
  const { THREE, TSL, utils } = S;
  const { Fn, vec2, vec3, vec4, float, int, uniform, texture, uv, If, Loop, min, mix, cos, sin, sqrt, dot, cross, normalize, abs, luminance, PI, getScreenPosition } = TSL;
  const K = defaults(SCREEN_LIGHT_KNOBS.bounce, knobs);
  const U = { rays: uniform(int(0)), steps: uniform(int(0)), maxD: uniform(0), thick: uniform(0), maxL: uniform(0), ground: uniform(new THREE.Color()), size: uniform(new THREE.Vector2(1, 1)), upView: uniform(new THREE.Vector3()), glow: uniform(1), maxG: uniform(40) };
  const push = () => { U.rays.value = Math.round(K.rays); U.steps.value = Math.round(K.steps); U.maxD.value = K.maxDistance; U.thick.value = K.thickness; U.maxL.value = K.maxRadiance; U.glow.value = K.glow ?? 1; U.maxG.value = K.maxGlow ?? 40; };
  push();
  // low, full, acc: .rgb one-bounce irradiance (linear HDR), .w view distance
  const low = utils.makeRT(), full = utils.makeRT(), acc = utils.accumulator('bounce', full);
  const depth = texture(S.depthTexture), normal = texture(S.normalTexture), history = texture(S.historyTexture), emission = S.emissionTexture ? texture(S.emissionTexture) : null;
  const trace = Fn(() => {
    const coord = uv(), d = depth.sample(coord).r, out = vec4(0, 0, 0, 1e6).toVar();
    If(notSkyDepth(TSL, d), () => {
      const P = utils.viewPos(depth, coord).toVar(), dist = P.z.negate(), N = normalize(normal.sample(coord).xyz).toVar();
      const T = normalize(cross(abs(N.y).lessThan(0.99).select(vec3(0, 1, 0), vec3(1, 0, 0)), N)).toVar(), B = cross(N, T).toVar();
      const n0 = utils.noise(0), n1 = utils.noise(31.7), n2 = utils.noise(71.1), sum = vec3(0).toVar(), start = P.add(N.mul(dist.mul(0.003).add(0.02))).toVar();
      Loop({ start: int(0), end: loopEnd(U.rays, 32), type: 'int', condition: '<' }, ({ i }) => {
        const fi = float(i), u1 = fi.add(n0).div(float(U.rays)).fract(), u2 = fi.mul(0.618034).add(n1).fract(), r = sqrt(u1), a = u2.mul(2 * Math.PI);
        const dir = T.mul(r.mul(cos(a))).add(B.mul(r.mul(sin(a)))).add(N.mul(sqrt(float(1).sub(u1)))).toVar(), hitUV = vec2(-1).toVar();
        Loop({ start: int(0), end: loopEnd(U.steps, 64), type: 'int', condition: '<' }, ({ i: j }) => {
          const t = float(j).add(n2).add(0.5).div(float(U.steps)), Q = start.add(dir.mul(t.mul(t).mul(U.maxD))), q = getScreenPosition(Q, utils.U.proj);
          const inside = q.x.greaterThan(0).and(q.x.lessThan(1)).and(q.y.greaterThan(0)).and(q.y.lessThan(1)), sd = depth.sample(q).r, delta = utils.viewPos(depth, q).z.sub(Q.z);
          hitUV.assign(inside.and(notSkyDepth(TSL, sd)).and(delta.greaterThan(0)).and(delta.lessThan(U.thick.mul(t.mul(2).add(1)))).and(hitUV.x.lessThan(0)).select(q, hitUV));
        });
        If(hitUV.x.greaterThanEqual(0), () => {
          const Hw = utils.U.viewInv.mul(vec4(utils.viewPos(depth, hitUV), 1)), pc = utils.U.prevViewProj.mul(Hw), puv = vec2(pc.x.div(pc.w).mul(0.5).add(0.5), pc.y.div(pc.w).mul(-0.5).add(0.5));
          /* the hit's own emission (the main pass's emissive target, last frame like the colour) is split off: the lit part keeps its clamp, the glow takes bounce.glow and its own */
          const L = finNode(TSL, history.sample(puv).rgb).toVar(), E = (emission ? emission.sample(puv).rgb.max(0).min(L.max(0)) : vec3(0)).toVar(), D = L.sub(E).max(0).toVar();
          sum.addAssign(D.mul(min(float(1), U.maxL.div(luminance(D).max(1e-4)))).add(E.mul(min(float(1), U.maxG.div(luminance(E).max(1e-4)))).mul(U.glow)));
        }).Else(() => { sum.addAssign(U.ground.mul(dot(dir, U.upView).negate().max(0).mul(2).min(1))); });
      });
      out.assign(vec4(sum.mul(PI).div(float(U.rays)), dist));
    });
    return out;
  });
  // sky pixels carry the denoiser's background depth (1e4 >= its skyDepth 9000), so it passes them through
  const qTrace = utils.makeQuad(trace(), 'bounce-trace'), qResolve = utils.makeQuad(utils.bilateral(texture(low.texture), depth, U.size, [0, 0, 0, 1e4], 2, 0.05), 'bounce-resolve');
  const strength = uniform(K.strength), saturation = uniform(K.saturation), on = uniform(1), ground = new THREE.Color();
  // while the camera moves the bounce is one noisy frame (the still view averages it); the denoiser's temporal and variance-guided filter cleans it then. Inputs from what the screen light already has: the bounce (.rgb) and its view distance (.w), the pre-pass normal turned to world, a white albedo, the motion from the depth reprojected through last frame's camera. Off: bounce.denoise false (LIGHT_SCHEMA)
  const dn = { den: null, pending: null, size: [0, 0], out: utils.makeRT(), white: utils.makeRT(), nW: utils.makeRT(), mv: utils.makeRT(THREE.RGBAFormat, THREE.HalfFloatType), use: uniform(0), src: texture(new THREE.Texture()) };
  const { normalize: nz } = TSL;
  const qNormal = utils.makeQuad(Fn(() => { const n = normal.sample(uv()).xyz; return vec4(nz(utils.U.viewInv.mul(vec4(n, 0)).xyz), 1); })(), 'bounce-normal-world');
  const qMotion = utils.makeQuad(Fn(() => { const c = uv(), Hw = utils.U.viewInv.mul(vec4(utils.viewPos(depth, c), 1)), pc = utils.U.prevViewProj.mul(Hw), puv = vec2(pc.x.div(pc.w).mul(0.5).add(0.5), pc.y.div(pc.w).mul(-0.5).add(0.5)); return vec4(c.sub(puv), 0, 1); })(), 'bounce-motion');
  const qCopy = utils.makeQuad(Fn(() => dn.src.sample(uv()))(), 'bounce-denoised-copy');
  const denoise = (frame) => {
    if (K.denoise === false || frame.still) { dn.use.value = 0; return; }
    const [w, h] = this_size(); if (!w) return;
    if (!dn.den || dn.size[0] !== w || dn.size[1] !== h) { if (!dn.pending) { dn.den?.dispose(); dn.den = null; dn.size = [w, h];
      dn.pending = import('./denoise/denoiser.js').then((m) => m.createDenoiser({ THREE, TSL, renderer: S.renderer, width: w, height: h, depthChannel: 'w', normalEncoding: 'signed' })).then((d) => { dn.den = d; dn.src.value = d.svgf.output; utils.clearRT(dn.white, 1, 1, 1, 1); }).catch((e) => { console.warn('bounce denoiser', e); K.denoise = false; }).finally(() => { dn.pending = null; }); }
      dn.use.value = 0; return; }
    qNormal.render(dn.nW); qMotion.render(dn.mv);
    dn.den.still(false); dn.den.denoise({ radiance: full.texture, depth: full.texture, normal: dn.nW.texture, albedo: dn.white.texture, motion: dn.mv.texture });
    qCopy.render(dn.out); dn.use.value = 1;
  };
  let sz = [0, 0]; const this_size = () => sz;
  return { name: 'bounce', knobs: K, acc, dn, emission,
    node: (screenUV) => { const g = mix(acc.node.sample(screenUV).rgb, texture(dn.out.texture, screenUV).rgb, dn.use), l = luminance(g); return mix(vec3(l), g, saturation).max(0).mul(strength).mul(on); },
    setSize(w, h) { low.setSize(Math.max(1, Math.round(w * K.resolution)), Math.max(1, Math.round(h * K.resolution))); full.setSize(w, h); acc.setSize(w, h); for (const r of [dn.out, dn.white, dn.nW, dn.mv]) r.setSize(w, h); U.size.value.set(low.width, low.height); this._size = [w, h]; sz = [w, h]; },
    set(k = {}) { let rs = false; for (const key in k) if (key in K) { if (key === 'resolution' && k[key] !== K.resolution) rs = true; K[key] = k[key]; } push(); strength.value = K.strength; saturation.value = K.saturation; if (rs && this._size) this.setSize(...this._size); },
    setOn(v) { on.value = v ? 1 : 0; },
    render(frame) {
      ground.set(K.groundColor);
      const sunE = frame.sunColor.clone().multiplyScalar(frame.sunIntensity * Math.max(0, frame.sunDirWorld.y));
      U.ground.value.copy(ground).multiply(sunE.add(frame.skyIrradiance)).multiplyScalar(K.groundBounce / Math.PI); U.upView.value.copy(frame.upView);
      if (acc.converged(K.accumulate, frame.still)) { dn.use.value = 0; return false; } qTrace.render(low); qResolve.render(full); acc.push(frame.still, K.accumulate); denoise(frame); return true;
    },
    clear() { acc.clear(0, 0, 0, 1); dn.use.value = 0; },
    dispose() { low.dispose(); full.dispose(); acc.dispose(); qTrace.material.dispose(); qResolve.material.dispose(); dn.den?.dispose(); for (const r of [dn.out, dn.white, dn.nW, dn.mv]) r.dispose(); for (const q of [qNormal, qMotion, qCopy]) q.material.dispose(); } };
}

/** the screen-space light for createCamera (see the header) */
export function createScreenLight({ THREE, TSL, renderer, scene, camera, sun = null, over = null, history = null, emission = null, knobs = {}, prepassLayers = null, contactScale = 1, leanCut = false }) {
  // leanCut: the contact-only pre-pass leaves cut-outs (leaf cards, shells) out of the shared depth draw, so they add no pipeline; a card casts no contact shade, the shadow map has it prepassLayers: a layer mask for the depth and normal pre-pass only, so fine detail that barely moves AO or bounce can skip it
  const { screenUV, vec4, mrt, normalView } = TSL;
  const utils = screenUtils({ THREE, TSL, renderer });
  // the pre-pass: view normal (.xyz) and device depth (1 = sky), drawn with our shared depth shader (over) where it draws the same, cut-outs on their own
  const pre = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, generateMipmaps: false }); pre.texture.name = 'output'; (pre.userData ??= {}).lensPerFrame = true; /* a SHOWN pass (contact shadows, AO and bounce read it this frame) that may run one frame in two; never held by nostall's offscreen cap, which would leave holes in its casters */   /* MRT binds outputs by name (r186) */
  /*
 * the scene pass's own depth format (three's default, depth24plus), not float: a material that copies the depth (viewportDepthTexture: the pond) failed its copy
 * into the pre-pass each time (depth32float into depth24plus), and a second depth format is a second pipeline for every material
 */
  pre.depthTexture = depthTexture(THREE, 1, 1, renderer);
  const preMRT = mrt({ output: vec4(normalView, 1) });
  const S = { THREE, TSL, renderer, utils, depthTexture: pre.depthTexture, normalTexture: pre.texture, historyTexture: history ?? new THREE.Texture(), emissionTexture: emission, contactScale };
  const fx = { ao: createAO(S, knobs.ao), contact: createContact(S, knobs.contact), bounce: createBounce(S, knobs.bounce) };
  const list = [fx.ao, fx.contact, fx.bounce], enabled = { ao: true, contact: !!sun, bounce: true, ...knobs.enabled };
  const frame = { still: false, count: 0, sunDirWorld: new THREE.Vector3(0, 1, 0), sunDirView: new THREE.Vector3(), upView: new THREE.Vector3(), sunColor: new THREE.Color(), sunIntensity: 0, skyIrradiance: new THREE.Color() };
  const prevVP = new THREE.Matrix4(), VP = new THREE.Matrix4(), size = new THREE.Vector2(), ran = { pre: false, ao: false, contact: false, bounce: false };
  /* at rest contact shadows redraw only for what they depend on (still-key.js createContactRest: a caster changed, an invalidate, the wind's sway while it is not held) */
  let version = 0, camRef = [], camN = 0; const tracker = createStillTracker(), contactRests = createContactRest();
  const sync = () => { for (const f of list) { f.setOn(enabled[f.name]); if (!enabled[f.name]) f.clear(); } };
  const resize = () => { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); if (s.equals(size)) return; size.copy(s); pre.setSize(Math.max(1, Math.round(s.x * contactScale)), Math.max(1, Math.round(s.y * contactScale)));   /* contactScale < 1: a contact-only light (AO and bounce off) draws its pre-pass small too */ for (const f of list) f.setSize(s.x, s.y); sync(); version++; };
  const sky = (out) => { out.setRGB(0, 0, 0); scene.traverseVisible((o) => { if (o.isHemisphereLight || o.isAmbientLight) out.add(o.color.clone().multiplyScalar(o.intensity)); }); return out; };
  const SL = {
    knobs: Object.fromEntries(list.map((f) => [f.name, f.knobs])), enabled, frame, ran, fx, pre, diag: tracker.diag, get version() { return version; }, accFrames: () => Object.fromEntries(list.map((f) => [f.name, f.acc ? [f.acc.frames, f.knobs.accumulate] : null])),
    aoNode: fx.ao.node(screenUV), giNode: fx.bounce.node(screenUV), contactNode: fx.contact.node(screenUV),
    set(k = {}) { if (k.enabled) { Object.assign(enabled, k.enabled); sync(); } for (const f of list) if (k[f.name]) f.set(k[f.name]); version++; return SL; },
    /** the depth-only override's wrap (atmosphere.js depthOnlyPass); null draws every material's own unlit shader */
    over,
    update() {
      resize(); camera.updateMatrixWorld();
      if (sun) { sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); frame.sunDirWorld.subVectors(sun.position, sun.target.position).normalize(); frame.sunColor.copy(sun.color); frame.sunIntensity = sun.intensity; }
      const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
      /*
 * light-lab at rest saw the camera "move" 20 times in 10 s, each a pre-pass and a march): a toFixed key flips when a value wobbles across a rounding edge;
 * the camera now counts as moved only past a tolerance from the pose of its last move (1e-4: 0.1 mm, a ten-thousandth of a rotation)
 */
      if (camRef.some((v, i) => Math.abs(v - e[i]) > 1e-4) || camRef.length !== 16) { camRef = Array.from(e); camN++; }
      frame.still = tracker.step([String(camN),p[0].toFixed(5) + p[5].toFixed(5), frame.sunDirWorld.toArray().map((v) => v.toFixed(4)).join(), String(frame.sunIntensity), String(version)]); frame.count = frame.still ? frame.count + 1 : 0;
      const U = utils.U; U.proj.value.copy(camera.projectionMatrix); U.projInv.value.copy(camera.projectionMatrixInverse); U.view.value.copy(camera.matrixWorldInverse); U.viewInv.value.copy(camera.matrixWorld); U.prevViewProj.value.copy(prevVP);
      U.frame.value = frame.still ? frame.count % 4096 : 0;
      VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frame.sunDirView.copy(frame.sunDirWorld).transformDirection(camera.matrixWorldInverse); frame.upView.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); if (enabled.bounce) sky(frame.skyIrradiance);   /* the sky walk (the whole scene, each frame) feeds the bounce only */
      /* while the camera, the sun and the knobs rest, contact shadows keep their last march; the pre-pass then runs only when something else needs it (contactRests above) */
      const restC = contactRests(frame); ran.contactRest = restC;
      const need = (enabled.contact && fx.contact && !restC) || list.some((f) => enabled[f.name] && f.acc && !f.acc.converged(f.knobs.accumulate, frame.still));
      /*
 * the pre-pass draws every caster of the scene again. While the light's transient work presses the frames (light-admit.js: a drag of the sun or the air, a
 * shadow storm) it waits one frame in two, with every effect that reads it (they keep their last result, never a stale pre-pass with a new camera); the draws it makes are counted in the
 * frame's caster cap, so the cascades after it see them
 */
      const LG = lightLedger(), defer = !!need && LG.pressed() && !LG.optional('contactPre', 1);
      ran.pre = !!need && !defer; ran.deferred = defer;
      const prt = renderer.getRenderTarget(), pm = renderer.getMRT(), ptr = renderer.transparent, lit = renderer.lighting.enabled;
      if (need && !defer) {
        const inf = renderer.info?.render, d0 = inf?.drawCalls ?? 0;
        renderer.setRenderTarget(pre); renderer.setMRT(preMRT); renderer.transparent = false; renderer.lighting.enabled = false;
        const mask = camera.layers.mask; if (prepassLayers != null) camera.layers.mask = prepassLayers;
        try { const draw = () => renderer.render(scene, camera); if (over?.userData?.wrap) over.userData.wrap(renderer, camera, draw, { lean: leanCut }); else draw(); }
        finally { camera.layers.mask = mask; renderer.transparent = ptr; renderer.setMRT(null); renderer.lighting.enabled = lit; }
        const d1 = inf?.drawCalls ?? 0, draws = d1 >= d0 ? d1 - d0 : d1; ran.preDraws = draws; LG.contact({ casters: draws });   /* its own lane, never the cascades' caster cap */
      }
      for (const f of list) ran[f.name] = !defer && enabled[f.name] && !(f === fx.contact && restC) ? f.render(frame) !== false : false;
      renderer.setRenderTarget(prt); renderer.setMRT(pm); if (!defer) prevVP.copy(VP);   /* a deferred frame keeps the history's own view (the next march reprojects from it) */
    },
    dispose() { for (const f of list) f.dispose(); pre.dispose(); const a = globalThis.__screenLights, i = a ? a.indexOf(SL) : -1; if (i >= 0) a.splice(i, 1); if (globalThis.__screenLight === SL) globalThis.__screenLight = a?.at(-1) ?? null; },   /* a disposed light leaves the debug list (each post rebuild added one and kept it) */
  };
  globalThis.__screenLight = SL; (globalThis.__screenLights ??= []).push(SL);   /* a debug handle: the grain probe reads its still tracker and accumulators */
  return SL;
}

/*
 * createScreenLight plus the scene drawn once into its own target with AO on the ambient light
 * and the bounce on the indirect light (three's builtinGIContext); the bounce reads last frame's lit image. For standalone pages that own their post;
 * camera keeps using createScreenLight with its own scene pass.
 * const L = createLitLight({ THREE, TSL, renderer, scene, camera, sun, prepassLayers, knobs });  pipeline.outputNode = L.node;  each frame L.update();  L.set({ enabled, ao, bounce, contact }); L.depthTexture
 */
export function createLitLight({ THREE, TSL, renderer, scene, camera, sun = null, knobs = {}, prepassLayers = null }) {
  const { texture, screenUV, context, builtinGIContext } = TSL;
  const main = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, generateMipmaps: false });
  main.depthTexture = depthTexture(THREE, 1, 1, renderer); main.depthTexture.type = THREE.FloatType; (main.userData ??= {}).lensPerFrame = true;   /* the lit scene pass a standalone page shows; never held by the offscreen cap */
  const SL = createScreenLight({ THREE, TSL, renderer, scene, camera, sun, history: main.texture, knobs, prepassLayers });
  if (!knobs.enabled?.contact) SL.set({ enabled: { contact: false } });
  const sceneCtx = context({ ...renderer.contextNode.getFlowContextData(), ...builtinGIContext(SL.aoNode, SL.giNode).value });
  const size = new THREE.Vector2();
  const L = Object.create(SL);
  L.node = texture(main.texture, screenUV); L.depthTexture = SL.pre.depthTexture; L.main = main; L.screen = SL;
  L.set = (k = {}) => { SL.set(k); return L; };
  L.update = () => {
    const s = renderer.getDrawingBufferSize(size); if (main.width !== s.x || main.height !== s.y) main.setSize(s.x, s.y);
    SL.update();
    const prt = renderer.getRenderTarget(), pm = renderer.getMRT(), pc = renderer.contextNode;
    renderer.contextNode = sceneCtx; renderer.setRenderTarget(main);
    try { renderer.render(scene, camera); } finally { renderer.contextNode = pc; renderer.setRenderTarget(prt); renderer.setMRT(pm); }
  };
  L.dispose = () => { SL.dispose(); main.dispose(); };
  return L;
}
