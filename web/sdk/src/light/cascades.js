// cascades.js: the sun's shadows as cascades with soft penumbrae. It REPLACES the rig's single shadow box (rig.js adoptPhotoLight: one 4096 map 340 m square ahead of the camera, whose 8 cm texels drew the green hills' tree shadow in blocks): up to four nested maps reaching `maxFar` (1 km), each a fixed square snapped to whole texels (no crawling edges), filtered with percentage-closer soft shadows (a blocker search, then a penumbra as wide as the caster's height times the sun's size), cut-out leaves casting dappled light. A cascade re-renders only when it, the sun or a knob moves. Credits: cascade fitting, splits, texel snapping and the cross-fade ported from three.js examples/jsm/csm/CSMShadowNode.js (MIT); PCSS from Fernando 2005 (method only). const sh = createShadows({ THREE, TSL, renderer, camera, sun, knobs }) sets sun.shadow.shadowNode; sh.set(knobs), sh.invalidate(), sh.update() each frame, sh.raysLight: a cascade's light the sun's rays (GodraysNode) march through (it carries isDirectionalLight for that read only; three never counts it as a light) Knobs in the shared shape with planner words and tiers (LIGHT_SCHEMA shadow.*).

import { isRev } from '../speed/depth-mode.js';
import { stillSeed } from './still-seed.js';
import { lightLedger, cascadeAdmit, registerShadowOwner } from '../speed/light-admit.js';   /* the cascades' redraws within the frame's shadow pixel and caster caps, nearest first */
import { loopEnd } from '../speed/gpu-bounds.js';   /* a loop whose end comes from a uniform stops at a constant (loopEnd), so a garbage count never hangs the card */
/*
 * a nested pass that hides part of the scene for its own render (the villa pool's outside-only reflection) must not redraw the cascades:
 * their maps are cached, so a map drawn there kept the hidden casters out until the next move. holdShadows(fn) runs fn with every cascade's redraw put off (it stays due for the next pass).
 * A count on globalThis, so every copy of this module (sdk/src and its web copy) reads the same hold
 */
const HOLD = Symbol.for('lens.cascades.hold');
export function holdShadows(fn) { globalThis[HOLD] = (globalThis[HOLD] || 0) + 1; try { return fn(); } finally { globalThis[HOLD]--; } }
const held = () => (globalThis[HOLD] || 0) > 0;
/*
 * INSIDE A ROOM THE FIRST CASCADE IS TIGHT. The practical split put cascade 0 over 0.1 to 50 m (116 m wide,
 * 5.7 cm texels), so a chair leg or a seat slat cast nothing the 1.5-texel penumbra floor and the 1.2-texel normal bias left: the furniture's long sun shadows across View 9's floor were all
 * missing live (casting off changed the floor by 1.8 %). A page part that knows the camera is indoors (a villa's interior, villas.js) asks shadowNear(owner, metres): while any owner asks, cascade 0
 * ends there (8 m: about 14 m wide, 0.7 cm texels at 2048) and the rest share what is left by the same scheme. shadowNear(owner, 0) gives it back. A count on globalThis, as the hold
 */
const NEAR = Symbol.for('lens.cascades.near');
export function shadowNear(owner, metres = 0) { const M = (globalThis[NEAR] ??= new Map()); if (metres > 0) M.set(owner, metres); else M.delete(owner); }
const nearHint = () => { const M = globalThis[NEAR]; if (!M || !M.size) return 0; let m = Infinity; for (const v of M.values()) m = Math.min(m, v); return Number.isFinite(m) ? m : 0; };
/*
 * THE SUN THROUGH GLASS. Glass casts no shadow, so the sun's patch on a room's floor came in at full
 * strength live and its glow veiled the furniture's shadows. Inside a room the sun can only arrive through the glazing, so a page part that knows its rooms (a
 * villa: villa.js, while its interior is built) gives their boxes (centre, half, yaw: the lamps' room boxes) and the panes' transmission: the cascaded sun is multiplied by tau inside them (a 0.15 m
 * soft edge, as the lamps' boxes). At most GLASS_MAX boxes; none asked: the shader skips it (one branch on a count). sunGlass(owner, null) gives it back
 */
export const GLASS_MAX = 16;
const GLASS = Symbol.for('lens.cascades.glass');
export function sunGlass(owner, boxes = null, tau = 1) { const M = (globalThis[GLASS] ??= new Map()); if (boxes?.length && tau < 0.999) M.set(owner, { boxes, tau: Math.max(0, tau) }); else M.delete(owner); }
/** the boxes and tau the shader reads: [count, tau, A (centre xyz, sin yaw) x GLASS_MAX, B (half xyz, cos yaw) x GLASS_MAX] as plain arrays; pure (Node-tested) */
export function glassPack() { const M = globalThis[GLASS], A = [], B = []; let tau = 1;
  if (M) for (const { boxes, tau: t } of M.values()) { tau = Math.min(tau, t); for (const b of boxes) { if (A.length >= GLASS_MAX) break; const y = b.yaw ?? 0; A.push([b.centre[0], b.centre[1], b.centre[2], Math.sin(y)]); B.push([b.half[0], b.half[1], b.half[2], Math.cos(y)]); } }
  return { n: A.length, tau, A, B }; }
/** the CPU twin of the shader's factor at world point p (1 outside every box, tau inside) */
export function glassFactor(p, P = glassPack()) { const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; let g = 0;
  for (let i = 0; i < P.n; i++) { const a = P.A[i], b = P.B[i], cx = p[0] - a[0], cy = p[1] - a[1], cz = p[2] - a[2], lx = cx * b[3] - cz * a[3], lz = cx * a[3] + cz * b[3];
    g = Math.max(g, (1 - sm(b[0], b[0] + 0.15, Math.abs(lx))) * (1 - sm(b[1], b[1] + 0.15, Math.abs(cy))) * (1 - sm(b[2], b[2] + 0.15, Math.abs(lz)))); }
  return 1 + (P.tau - 1) * g; }
export const SHADOW_KNOBS = {
  cascades: { type: 'integer', default: 4, min: 1, max: 4, rebuild: true, group: 'light', tier: 'expert', words: ['shadow quality', 'speed'], desc: 'How many nested shadow maps cover the view; each one more is one more draw of the casters' },
  mapSize: { type: 'integer', default: 2048, min: 512, max: 4096, step: 512, rebuild: true, group: 'light', tier: 'expert', words: ['shadow quality', 'blocky shadows'], desc: 'Each shadow map\'s size; higher keeps near edges crisp, at a memory and fill cost' },
  maxFar: { type: 'number', default: 1000, min: 100, max: 2000, group: 'light', tier: 'more', words: ['shadow distance', 'far shadows'], desc: 'How far from the camera shadows reach, in metres; they fade over the last tenth' },
  split: { type: 'number', default: 0.8, min: 0, max: 1, group: 'light', tier: 'expert', words: ['shadow detail'], desc: 'How the cascades share the distance: 0 evenly, 1 detail packed near the camera' },
  lightMargin: { type: 'number', default: 300, min: 20, max: 2000, group: 'light', tier: 'expert', words: ['missing shadows', 'hills behind'], desc: 'How far toward the sun beyond the view casters are still caught, in metres' },
  sunAngle: { type: 'number', default: 0.53, min: 0, max: 8, group: 'light', tier: 'essential', words: ['soft shadows', 'hazy', 'crisp shadows', 'dreamy'], desc: 'The sun\'s width in degrees: 0.53 is the real sun, 2 to 4 reads hazy, 6 and more a soft dreamy light' },
  minPenumbra: { type: 'number', default: 1.5, min: 0.5, max: 4, group: 'light', tier: 'expert', words: ['jaggies'], desc: 'Softness floor in shadow-map texels, so no edge stair-steps' },
  maxPenumbra: { type: 'number', default: 1.2, min: 0.05, max: 6, group: 'light', tier: 'more', words: ['soft shadows'], desc: 'Widest penumbra, in metres; caps the blur under tall casters' },
  blockerRange: { type: 'number', default: 40, min: 2, max: 200, group: 'light', tier: 'expert', words: ['tall trees'], desc: 'Tallest caster-to-ground distance the search looks for, in metres' },
  blockerSamples: { type: 'integer', default: 12, min: 4, max: 32, group: 'light', tier: 'expert', words: ['speed', 'noise'], desc: 'Taps that find how high the caster is' },
  filterSamples: { type: 'integer', default: 16, min: 4, max: 48, group: 'light', tier: 'expert', words: ['speed', 'grain'], desc: 'Taps that blur the penumbra' },
  bias: { type: 'number', default: 0.04, min: 0, max: 0.5, group: 'light', tier: 'expert', words: ['acne', 'stripes'], desc: 'Depth offset toward the sun in metres; raise if surfaces show striped self-shadowing' },
  normalBias: { type: 'number', default: 1.2, min: 0, max: 4, group: 'light', tier: 'expert', words: ['acne', 'slopes'], desc: 'Offset along the surface normal in texels; fixes acne on slopes facing away from the sun' },
  blend: { type: 'number', default: 0.15, min: 0, max: 0.4, group: 'light', tier: 'expert', words: ['seams'], desc: 'How much neighbouring cascades overlap and cross-fade' },
  alwaysUpdate: { type: 'boolean', default: false, group: 'light', tier: 'expert', words: ['moving shadows', 'wind'], desc: 'Re-render every map every frame, for casters that move; off re-renders a cascade only when it or the sun moves' },
  swayCascades: { type: 'integer', default: 1, min: 0, max: 4, group: 'light', tier: 'expert', words: ['moving shadows', 'wind', 'speed'], desc: 'How many of the nearest cascades redraw for casters the wind sways; the farther ones keep them at rest ' },
  farInterval: { type: 'integer', default: 3, min: 1, max: 8, group: 'light', tier: 'expert', words: ['speed'], desc: 'While the camera moves, outer cascades refresh at most every this many frames' },
  strength: { type: 'number', default: 1, min: 0, max: 1, group: 'light', tier: 'more', words: ['shadow darkness'], desc: 'How dark the sun shadow is: 1 blocks all sunlight' },
};

export const SHADOW_TIERS = {
  desktop: { cascades: 4, mapSize: 2048, blockerSamples: 12, filterSamples: 16 },
  phone: { cascades: 3, mapSize: 1024, blockerSamples: 6, filterSamples: 8, maxFar: 600 },
};

export function createShadows({ THREE, TSL, renderer, camera, sun, knobs = {} }) {
  const { Fn, float, int, vec2, vec4, ivec2, uniform, reference, renderGroup, If, Loop, min, max, clamp, mix, smoothstep,
    texture, textureLoad, screenCoordinate, interleavedGradientNoise, positionView, positionWorld, viewZToOrthographicDepth, shadow, cos, sin, sqrt, abs, uniformArray } = TSL;

  const K = {};
  for (const k in SHADOW_KNOBS) K[k] = knobs[k] ?? SHADOW_KNOBS[k].default;

  // live uniforms shared by every cascade's filter
  const U = {
    sunWidth: uniform(0), minPenumbra: uniform(0), maxPenumbra: uniform(0), blockerRange: uniform(0),
    blockerSamples: uniform(int(0)), filterSamples: uniform(int(0)), fadeStart: uniform(0.9), debug: uniform(0), active: uniform(1),
  };
  const pushUniforms = () => {
    U.sunWidth.value = 2 * Math.tan(THREE.MathUtils.degToRad(K.sunAngle) / 2);
    U.minPenumbra.value = K.minPenumbra; U.maxPenumbra.value = K.maxPenumbra; U.blockerRange.value = K.blockerRange;
    U.blockerSamples.value = Math.round(K.blockerSamples); U.filterSamples.value = Math.round(K.filterSamples);
    sun.shadow.intensity = K.strength;
  };

  // vogel disk sample i of n, rotated by phi (golden-angle spiral)
  const vogel = (i, n, phi) => {
    const r = sqrt(float(i).add(0.5).div(float(n)));
    const t = float(i).mul(2.399963).add(phi);
    return vec2(cos(t), sin(t)).mul(r);
  };

  // PCSS for one cascade. `shadow` is the cascade's LightShadow: its ortho camera gives metres per uv and per depth.
  // shadowCoord (from three's ShadowNode): .xy = uv in this cascade's map, 0..1; .z = receiver depth in the light's
  // orthographic camera, 0 (near) .. 1 (far), linear in metres over camera.far − camera.near, bias already applied.
  // depthTexture: the cascade's shadow map, nearest caster depth on the same 0..1 scale (forward: 1 = no caster; reversed: 0 = no caster, a nearer caster is larger).
  const pcssFilter = Fn(({ depthTexture, shadowCoord, shadow: sh }) => {
    const size = reference('mapSize', 'vec2', sh).setGroup(renderGroup);
    const halfW = reference('camera.right', 'float', sh).setGroup(renderGroup);
    const near = reference('camera.near', 'float', sh).setGroup(renderGroup);
    const far = reference('camera.far', 'float', sh).setGroup(renderGroup);
    const uvPerMetre = float(0.5).div(halfW).toVar();
    const texel = float(1).div(size.x).toVar();
    const depthRange = far.sub(near).toVar();
    const zR = shadowCoord.z.toVar();
    const phi = interleavedGradientNoise(screenCoordinate.xy).add(stillSeed(TSL)).mul(6.2831853).toVar();   // the settle steps the seed (still-seed.js), the taps of 32 frames average to the smooth penumbra
    const maxTexel = size.sub(1);
    // build a compare read first, so this texture's binding gets a comparison sampler (the raw loads below need none)
    const centre = texture(depthTexture, shadowCoord.xy).compare(zR).toVar();

    // 1. blocker search: average depth of the casters within the widest penumbra this receiver could have
    const searchUV = max(min(U.blockerRange.mul(U.sunWidth), U.maxPenumbra).mul(0.5).mul(uvPerMetre), texel.mul(U.minPenumbra)).toVar();
    const bSum = float(0).toVar(), bN = float(0).toVar();
    Loop({ start: int(0), end: loopEnd(U.blockerSamples, 64), type: 'int', condition: '<' }, ({ i }) => {
      const uv = shadowCoord.xy.add(vogel(i, U.blockerSamples, phi).mul(searchUV));
      const p = clamp(ivec2(uv.mul(size)), ivec2(0), ivec2(maxTexel));
      const d = textureLoad(depthTexture, p, int(0)).x;
      const hit = (isRev(renderer) ? d.greaterThan(zR) : d.lessThan(zR)).select(float(1), float(0));   /* reversed depth, a nearer caster has the LARGER value (the map is cleared to 0) */
      bSum.addAssign(d.mul(hit)); bN.addAssign(hit);
    });

    // 2. penumbra width from caster height × sun width, 3. percentage-closer filter over that width
    const lit = centre.max(1).toVar();
    If(bN.greaterThan(0), () => {
      const heightM = (isRev(renderer) ? bSum.div(bN).sub(zR) : zR.sub(bSum.div(bN))).mul(depthRange).max(0);
      const widthUV = clamp(heightM.mul(U.sunWidth).mul(uvPerMetre), texel.mul(U.minPenumbra), U.maxPenumbra.mul(uvPerMetre)).mul(0.5);
      const sum = float(0).toVar();
      Loop({ start: int(0), end: loopEnd(U.filterSamples, 64), type: 'int', condition: '<' }, ({ i }) => {
        const uv = shadowCoord.xy.add(vogel(i, U.filterSamples, phi.add(1.7)).mul(widthUV));
        sum.addAssign(texture(depthTexture, uv).compare(zR));
      });
      lit.assign(sum.div(float(U.filterSamples)));
    });
    return U.debug.equal(1).select(centre, U.debug.equal(2).select(bN.div(float(U.blockerSamples)).oneMinus(), lit));
  });

  // ------------------------------------------------------------------ the cascade node (port of CSMShadowNode)
  const _m = new THREE.Matrix4(), _orient = new THREE.Matrix4(), _orientInv = new THREE.Matrix4();
  const _dir = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3(), _box = new THREE.Box3(), _up = new THREE.Vector3(0, 1, 0);

  class CascadedShadowNode extends THREE.ShadowBaseNode {
    constructor(light, count) {
      super(light);
      this.count = count; this.camera = camera;
      this.breaks = new Array(count).fill(0);
      this._cascades = []; this.lights = []; this._shadowNodes = []; this.widths = [];
      this.slices = []; // per cascade: [near, far] in metres along view
      this.keys = []; this.lastRender = []; this.frame = 0; this.version = 0; this.renders = 0; this.active = true;
      this.dirty = new Array(count).fill(false); this.swayOnly = new Array(count).fill(false); this.boxes = []; this.frameRenders = 0; this.perCascade = new Array(count).fill(0);   /* a caster moved inside a cascade (shadow-cache.js walk) marks it dirty; boxes: each cascade's light-space box for that test */
      for (let i = 0; i < count; i++) {
        const lw = new THREE.Object3D(); lw.target = new THREE.Object3D(); lw.castShadow = true; lw.isDirectionalLight = true;   /* for GodraysNode's read only (three counts lights by isLight) */
        const s = light.shadow.clone();
        s.mapSize.set(K.mapSize, K.mapSize);
        s.filterNode = pcssFilter;
        lw.shadow = s;
        this.lights.push(lw);
        const sn = shadow(lw, s), own = sn.updateBefore;
        sn.updateBefore = function (frame) { if (held()) return; return own.call(this, frame); };
        this._shadowNodes.push(sn);
        this._cascades.push(new THREE.Vector2());   // .x: start, .y: end of this cascade, as a fraction of min(maxFar, camera.far), 0..1; written by fit(), read by setup()
      }
      this.fit();
    }

    // split distances (practical scheme) and the fixed square size of each cascade
    fit() {
      const cam = this.camera, n = Math.max(cam.near, 0.05), f = Math.min(cam.far, K.maxFar), N = this.count;
      const tanY = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), tanX = tanY * cam.aspect;
      let prev = n; const nh = nearHint(), tight = N >= 2 && nh > 2 * n && nh < f / 4;
      for (let i = 0; i < N; i++) {
        const t = (i + 1) / N, t1 = i / (N - 1);
        const d = i === N - 1 ? f : tight ? (i === 0 ? nh : THREE.MathUtils.lerp(nh + (f - nh) * t1, nh * Math.pow(f / nh, t1), K.split)) : THREE.MathUtils.lerp(n + (f - n) * t, n * Math.pow(f / n, t), K.split);
        this.breaks[i] = d / f;
        this._cascades[i].set(i === 0 ? 0 : this.breaks[i - 1], this.breaks[i]);
        // widest chord of the slice: far diagonal, or near corner to opposite far corner (rotation-invariant)
        const fx = tanX * d, fy = tanY * d, nx = tanX * prev, ny = tanY * prev;
        const farDiag = Math.hypot(2 * fx, 2 * fy), cross = Math.hypot(fx + nx, fy + ny, d - prev);
        let w = Math.max(farDiag, cross);
        w *= 1 + K.blend * 0.5;
        this.widths[i] = w; this.slices[i] = [prev, d];
        const sc = this.lights[i].shadow.camera;
        sc.left = sc.bottom = -w / 2; sc.right = sc.top = w / 2;
        prev = d;
      }
      this._fitKey = `${cam.fov}|${cam.aspect}|${cam.near}|${cam.far}|${K.maxFar}|${K.split}|${K.blend}|${nearHint()}`;
    }

    setup(builder) {
      const cameraNear = reference('camera.near', 'float', this).setGroup(renderGroup);
      const cascades = reference('_cascades', 'vec2', this).setGroup(renderGroup).setName('cascades');
      const shadowFar = uniform('float').setGroup(renderGroup).setName('shadowFar').onRenderUpdate(() => Math.min(K.maxFar, this.camera.far));
      const blend = uniform('float').setGroup(renderGroup).onRenderUpdate(() => K.blend);
      const linearDepth = viewZToOrthographicDepth(positionView.z, cameraNear, shadowFar).toVar('linearDepth');
      /* the sun through glass (sunGlass above): the rooms' boxes, read once a render */
      const gA = uniformArray(Array.from({ length: GLASS_MAX }, () => new THREE.Vector4()), 'vec4'), gB = uniformArray(Array.from({ length: GLASS_MAX }, () => new THREE.Vector4(1, 1, 1, 1)), 'vec4');
      const gN = uniform(int(0)).setGroup(renderGroup).onRenderUpdate(() => { const P = glassPack(); for (let i = 0; i < P.n; i++) { gA.array[i].fromArray(P.A[i]); gB.array[i].fromArray(P.B[i]); } gT.value = P.tau; return P.n; }), gT = uniform(1).setGroup(renderGroup);
      const last = this.count - 1;
      return Fn((b) => {
        this.setupShadowPosition(b);
        const ret = vec4(1).toVar('shadowValue');   // .rgba (all equal): sun visibility from the shadow maps, 0 (shadowed) .. 1 (lit); read by three's light node
        If(U.active.equal(1), () => {
        const cascade = vec2().toVar('cascade'), centre = float().toVar(), margin = float().toVar(), x0 = float().toVar(), y0 = float().toVar();
        for (let i = 0; i < this.count; i++) {
          cascade.assign(cascades.element(i));
          centre.assign(cascade.x.add(cascade.y).mul(0.5));
          margin.assign(cascade.y.sub(cascade.x).mul(blend));
          x0.assign(cascade.x.sub(margin.mul(0.5)));
          y0.assign(i === last ? cascade.y : cascade.y.add(margin.mul(0.5)));
          If(linearDepth.greaterThanEqual(x0).and(linearDepth.lessThanEqual(y0)), () => {
            let ratio = min(linearDepth.sub(x0), y0.sub(linearDepth)).div(margin.max(1e-5)).clamp(0, 1);
            if (i === 0) ratio = linearDepth.greaterThan(centre).select(ratio, 1);
            if (i === last) ratio = linearDepth.greaterThan(centre).select(1, ratio);
            ret.subAssign(this._shadowNodes[i].oneMinus().mul(ratio));
          });
        }
        });
        // fade the whole shadow out over the last tenth of maxFar
        const vis = mix(ret.clamp(0, 1), vec4(1), smoothstep(U.fadeStart, 1, linearDepth)).toVar('sunVis');
        If(gN.greaterThan(0), () => { const g = float(0).toVar('glassIn'), pw = positionWorld;
          Loop(loopEnd(gN, GLASS_MAX), ({ i }) => { const a = gA.element(i), b = gB.element(i), c = pw.sub(a.xyz), lx = c.x.mul(b.w).sub(c.z.mul(a.w)), lz = c.x.mul(a.w).add(c.z.mul(b.w));
            g.assign(max(g, float(1).sub(smoothstep(b.x, b.x.add(0.15), abs(lx))).mul(float(1).sub(smoothstep(b.y, b.y.add(0.15), abs(c.y)))).mul(float(1).sub(smoothstep(b.z, b.z.add(0.15), abs(lz)))))); });
          vis.mulAssign(mix(float(1), gT, g)); });
        return vis;
      })();
    }

    build(builder) { builder.addSequentialNode(this); return super.build(builder); }

    // before every render: place each cascade's light camera around its slice, snapped to whole texels
    updateBefore() {
      const light = this.light, parent = light.parent, cam = this.camera;
      if (!parent) return;
      const key = `${cam.fov}|${cam.aspect}|${cam.near}|${cam.far}|${K.maxFar}|${K.split}|${K.blend}|${nearHint()}`;
      if (key !== this._fitKey) this.fit();
      for (const lw of this.lights) if (lw.parent === null) { parent.add(lw.target); parent.add(lw); }
      _dir.subVectors(light.target.position, light.position).normalize();
      _orient.lookAt(light.position, light.target.position, _up);
      _orientInv.copy(_orient).invert();
      _m.multiplyMatrices(_orientInv, cam.matrixWorld);
      const tanY = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), tanX = tanY * cam.aspect; let drawn = 0, held = 0; const LG = lightLedger();
      for (let i = 0; i < this.count; i++) {
        const lw = this.lights[i], s = lw.shadow, sc = s.camera, w = this.widths[i];
        const [zn, zf] = this.slices[i];
        _box.makeEmpty();
        for (const z of [zn, zf]) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          _p.set(sx * tanX * z, sy * tanY * z, -z).applyMatrix4(_m); _box.expandByPoint(_p);
        }
        _box.getCenter(_c);
        const texel = w / s.mapSize.width;
        _c.x = Math.floor(_c.x / texel) * texel;
        _c.y = Math.floor(_c.y / texel) * texel;
        _c.z = _box.max.z + K.lightMargin;
        sc.near = 0.5; sc.far = K.lightMargin + w + 1;
        sc.updateProjectionMatrix();
        const bx = _c.x, by = _c.y, bz = _c.z;   /* the box in the LIGHT's axes, as touches() asks it. It was kept after the line below had turned it to the world's, so a caster was tested against a box that lies elsewhere: the wrong cascades redrew for it, and the nearest often not at all */
        _c.applyMatrix4(_orient);
        lw.position.copy(_c); lw.target.position.copy(_c).add(_dir);
        lw.updateMatrixWorld(); lw.target.updateMatrixWorld();
        s.bias = -K.bias / (sc.far - sc.near);
        s.normalBias = K.normalBias * texel;
        this.boxes[i] = { x: bx, y: by, z: bz, half: w / 2, far: sc.far };
        // re-render this cascade only when its placement, the sun or the knobs changed, or a caster inside it moved (cost scales with what moves)
        const key = `${_c.x.toFixed(3)},${_c.y.toFixed(3)},${_c.z.toFixed(2)}|${_dir.x.toFixed(5)},${_dir.y.toFixed(5)},${_dir.z.toFixed(5)}|${w}|${this.version}`;
        const stale = key !== this.keys[i] || this.dirty[i];
        const due = i < 2 || this.frame - this.lastRender[i] >= K.farInterval || this.keys[i] === undefined;
        s.autoUpdate = false;
        /*
 * a redraw goes through the frame's shadow caps (light-admit.js: pixels and caster draws, shared with the lamps' maps and the contact pre-pass); the nearest
 * cascade that wants one this frame always goes (it never starves), the farther ones only while the caps hold. One held back keeps its key, its dirty flag and its due: it redraws next frame
 */
        if (this.active && (K.alwaysUpdate || (stale && due))) {
          const steady = K.alwaysUpdate || (key === this.keys[i] && this.swayOnly[i]);   /* the wind's sway or alwaysUpdate: work a scene at rest does too (steady: never what makes a frame busy) */
          /*
 * AGED IN. While the camera moves cascades 0 and 1 are stale every frame and fill the pixel cap, so 2 and 3 were held for the whole move (before the caps they
 * redrew every farInterval frames). A cascade held twice in a row (cascadeAdmit; the far ones are only due every farInterval) now goes like the first: none starves. no map passes the caps, the nearest's first redraw included: a held one becomes a priority map that claims the next frame's room (the oldest claim first). Its shadow matrix is three's, updated only when
 * its map is redrawn (ShadowNode.renderShadow), so a held map and its matrix stay a pair; the contact pre-pass has its own lane (light-admit.js contact)
 */
          const hf = (this.heldFor ??= new Array(this.count).fill(0));
          if (!cascadeAdmit(LG, { px: s.mapSize.width * s.mapSize.height, casters: this.casters?.[i] ?? 0, drawn, steady, heldFor: hf[i] })) { held++; this.held = (this.held ?? 0) + 1; hf[i]++; this.maxHeldFor = Math.max(this.maxHeldFor ?? 0, hf[i]); continue; }
          if (hf[i] && drawn > 0) this.agedIn = (this.agedIn ?? 0) + 1; hf[i] = 0; s.needsUpdate = true; this.keys[i] = key; this.lastRender[i] = this.frame; this.renders++; this.dirty[i] = false; this.swayOnly[i] = false; this.perCascade[i]++; drawn++;
        }
      }
      this.frameRenders = drawn; this.frameHeld = held; this.orientInv = _orientInv;
      this.frame++;
    }

    dispose() {
      if (this.disposed) return; this.disposed = true;
      for (const lw of this.lights) if (lw.parent) { lw.parent.remove(lw.target); lw.parent.remove(lw); }
      for (const lw of this.lights) lw.shadow.dispose?.();
      super.dispose();
    }
  }

  let node = null, recompile = 0;
  const build = () => {
    if (node) {
      // a live rebuild: the light node caches its shadow graph, so reset it (this also disposes the old node) and
      // recompile materials by dropping castShadow for one frame
      sun.dispatchEvent({ type: 'dispose' });
      node.dispose();
      recompile = 2;
    }
    node = new CascadedShadowNode(sun, K.cascades);
    sun.shadow.shadowNode = node;
    sun.shadow.mapSize.set(K.mapSize, K.mapSize);
    return node;
  };
  pushUniforms(); build();
  /*
 * a sun whose materials compiled before the cascades came keeps the light's old
 * shadow graph. Reset it and recompile once, as a live rebuild does; update() then forces every cascade to render
 */
  if (sun.castShadow) { sun.dispatchEvent({ type: 'dispose' }); recompile = 2; }

  const api = {
    KNOBS: SHADOW_KNOBS, knobs: K,
    get node() { return node; },
    // returns true when a knob needed a rebuild (new cascade count or map size): materials then recompile once
    set(k = {}) {
      let rebuild = false;
      for (const key in k) if (key in SHADOW_KNOBS && k[key] !== K[key]) { if (SHADOW_KNOBS[key].rebuild) rebuild = true; K[key] = k[key]; }
      pushUniforms();
      if (rebuild) build(); else node.version++;
      return rebuild;
    },
    // on/off without recompiling: skips the filter and stops re-rendering the maps
    setActive(on) { node.active = on; U.active.value = on ? 1 : 0; if (on) node.version++; },
    // force every cascade to re-render next frame (call when casters moved)
    invalidate() { node.version++; },
    stats: () => ({ visits: node.frame, owing: api.owing(), rearmed: node.heldRearm ?? 0, renders: node.renders, lastFrame: node.frameRenders, perCascade: [...node.perCascade], casters: [...(node.casters ?? [])], held: node.held ?? 0, lastHeld: node.frameHeld ?? 0 }),
    owing() { if (!node?.active) return 0;   /* switched off (setActive) it redraws nothing, so its marks could never be paid; switched on again it redraws all */ let n = 0; for (let i = 0; i < (node?.count ?? 0); i++) if (node.dirty?.[i] && !node.swayOnly?.[i]) n++; return n; },
    /* how many casters stand in each cascade (shadow-cache.js's walk): the caster work a redraw of each costs, for the frame's caster cap */
    setCasters(counts) { node.casters = Array.from(counts ?? []); },
    /* casters moved in these cascades (bit i = cascade i), from shadow-cache.js's walk; only those redraw (far ones at farInterval) */
    markCasters(mask) { for (let i = 0; i < node.count; i++) if (mask & (1 << i)) { node.dirty[i] = true; node.swayOnly[i] = false; } },
    /** the wind sways casters: only the nearest swayCascades redraw (mask: the cascades that hold a swaying caster); the far ones keep them at rest */
    sway(mask = ~0) { for (let i = 0; i < Math.min(node.count, K.swayCascades); i++) if (mask & (1 << i)) { if (!node.dirty[i]) node.swayOnly[i] = true; node.dirty[i] = true; } },
    /** which cascades a world sphere touches (bit mask), against each cascade's light-space box as last placed */
    touches(x, y, z, r) { const M = node.orientInv?.elements; if (!M) return ~0; const lx = M[0] * x + M[4] * y + M[8] * z + M[12], ly = M[1] * x + M[5] * y + M[9] * z + M[13], lz = M[2] * x + M[6] * y + M[10] * z + M[14]; let m = 0;
      for (let i = 0; i < node.boxes.length; i++) { const b = node.boxes[i]; if (b && Math.abs(lx - b.x) <= b.half + r && Math.abs(ly - b.y) <= b.half + r && lz <= b.z + r && lz >= b.z - b.far - r) m |= 1 << i; }
      return m; },
    get count() { return node.count; },
    /** the cascade the sun's rays march through (the third, about 30 to 200 m, when there are four) */
    get raysLight() { return node.lights[Math.min(2, node.lights.length - 1)]; },
    // call once per frame before rendering (createLighting does): finishes a live rebuild
    update() {
      if (recompile === 2) { sun.castShadow = false; recompile = 1; }
      else if (recompile === 1) { sun.castShadow = true; recompile = 0; node.version++; node.dirty.fill(true); node.keys.length = 0; }   /* every cascade renders once after a recompile */
    },
    U,
    cascadeInfo: () => node.slices.map(([a, b], i) => ({ from: +a.toFixed(1), to: +b.toFixed(1), width: +node.widths[i].toFixed(1), texelCm: +(100 * node.widths[i] / K.mapSize).toFixed(2) })),
    dispose() { offOwner(); node?.dispose(); sun.shadow.shadowNode = undefined; },
  };
  /* cascadeAdmit (the frame's shadow caps, nearest first, aged in) decides when it redraws; no needsUpdate is set here */
  const offOwner = registerShadowOwner((shadow) => { const i = node?.lights?.findIndex((l) => l.shadow === shadow) ?? -1; if (i < 0) return false; node.dirty[i] = true; node.swayOnly[i] = false; node.heldRearm = (node.heldRearm ?? 0) + 1; return true; });
  sun.userData.cascades = api;   /* the settle packs the cascades closer while resting (light/settle-members.js) */
  return api;
}
