// carpet-far.js: THE FAR MATCH. What a far carpet needs so a long lens never magnifies its blades into dark dashes and its ring hand-overs never show as bands. Four parts, every carpet on the ground can take them: createGroundProbe(env, { mesh, size, res }) the ground's OWN albedo and normal round the camera: the ground mesh drawn top-down into two small targets with its own colour node (so whatever the host's ground is, a moss stack, a patchwork, a snow coat, the probe holds what that ground paints) and its geometric normal. The ortho camera stands AT the eye, so a ground shader that fades its detail with the distance to the camera fades it exactly as the eye sees it. Redrawn when the eye moves `move` m or every `every` s; its pipelines compile off the frame (compileAsync) and the match waits for them (have = 0 until then: the carpet draws as before). probe.albedoAt(xz) / normalAt(xz) / inside(xz) TSL reads at a world point; probe.update(camera) once a frame (idempotent within a frame); probe.stats(); probe.dispose() farMatchOver(env, mt, F) a member's (or a card's, or a shell's) material takes the ground: past F.U.fmFrom..fmTo its colour eases to the ground's albedo under it times a small per-row jitter (0.9 to 1.1: silhouette texture, no contrast of its own), and its normal is F.terrain (0.6) the terrain's everywhere and 85 % of the way at the far end, so a field shades like the hill it covers (README 5.2, lesson 7.4) centroidVaryings(TSL, names) the named varyings are interpolated at the centroid: under MSAA a blade thinner than a pixel covers one sample, and a varying read at the pixel centre outside the triangle extrapolates its root-to-tip colour (and a hash of an extrapolated seed jumps) past black or white: the speckle (lesson 7.1; 2510 to 290 dark pixels there) underBlades(TSL, colour, dist, U, cover) the ground under the blades darkens near the eye, only where a carpet covers it (cover), so a thinning ring shows ground of the blades' own depth rather than a lighter band (lesson 7.5) The ring's per-blade contrast flattening with distance (the dark root and the sunlit tip only within 3 to 22 m) is in the members (carpet-members.js tuftMember, FAR.flat). Snapped hashing (README 5.2): ours already is. Every row is made from its absolute cell (ci, cj) and the seed (tuft-clump.js cellTufts), so no blade swims as the eye walks. createFarMerge: the same rule for every kind the shared LOD service holds (lod-service.js): far away a thing is the ground's colour.
import { quatOf, qrot } from './cull.js';
import { guardCompileAsync } from '../speed/compile-guard.js';
import { createRetryGate } from '../speed/compile-retry.js';
import { budgetedCompile } from '../lens/slice-pace.js';
import { drawnFrame, drawnHooked } from '../speed/drawn-frame.js';
/*
 * past flat[1] a blade took its colour at height 0.45 times 0.9, the mid colour alone, while its far palette
 * (farPaletteOf: mid toward tip by 0.4), the far meadow and the grass that follows the land are that palette: the far ring read about a third darker than both. flatT 0.725 is the height whose
 * ramp is mid + 0.4 of the way to the tip, flatK 1 its shade: the far blade is the member's far palette colour, the same mean the near blades and the meadow beyond show
 */
export const FAR ={ from: 16, to: 40, terrain: 0.6, farN: 0.85, flat: [3, 22], flatT: 0.725, flatK: 1, under: 0.45, underTo: 100, jitter: 0.2 };

/** The ground probe: the ground mesh's own albedo and normal in two small targets round the eye. o: { mesh (the ground: its geometry, material and matrix are read live), size (m, default 160), res (default 512), move (m, 6), every (s, 2) } */
/*
 * when the ground probe compiles: the ground quiet for quietMs, every part placed (ready()), and its turn under the cover's last stage (gb-stall-13: one heavy item at a time).
 * gb-stall-15: in its OWN turn the cover's stages are done, so it waits neither for every part (a tuft
 * queue still streaming, the adds' growth) nor for the ground's quiet: it compiles then and follows the ground after. Pure (hold-carpets-test 9f)
 */
export function probeMayCompile(H, ready, sinceChangeMs, quietMs = 1500) {
  if (H?.finishing && H.finishTurn === 'ground probe') return true;
  /*
 * under the cover, before its last stage, it compiles BESIDE the others once the
 * land itself is made (open, land, fields) and its material has stood still for quietMs. A ground that changes after is compiled once more in its turn, as before (api.update: S.src)
 */
  if (H?.covering && !H.finishing && H.stages?.length) return sinceChangeMs >= quietMs && ['open', 'land', 'fields'].every((id) => { const s = H.stages.find((x) => x.id === id); return id === 'fields' ? !s || s.f >= 1 : !!s && s.f >= 1; });
  const turn = !H?.finishing || !H.finishTurn || H.finishTurn === 'ground probe';
  return sinceChangeMs >= quietMs && (typeof ready !== 'function' || ready() !== false) && turn;
}
export function createGroundProbe(env, o = {}) {
  const { THREE, TSL, renderer } = env, { uniform, vec2, vec3, float, texture, smoothstep, max, abs } = TSL;
  const size = o.size ?? 160, res = o.res ?? 512, move = o.move ?? 6, every = (o.every ?? 2) * 1000, texel = size / res;
  // mipmapped (made after each draw): a texel is a point sample of the ground's own fine pattern (the moss's half-metre mounds), and a far blade magnified by a long lens showed those samples as blotches of light and shade; the reads below take a level a metre or so across, finer near
  const mk = (name) => { const rt = new THREE.RenderTarget(res, res, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, generateMipmaps: true }); rt.texture.name = name; return rt; };
  const rtA = mk('ground-probe-albedo'), rtN = mk('ground-probe-normal');
  const U = { centre: uniform(new THREE.Vector2(1e6, 1e6)), size: uniform(size), have: uniform(0) };
  const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, -3000, 3000); cam.up.set(0, 0, -1);
  const scene = new THREE.Scene(), opts = { side: THREE.DoubleSide, fog: false, toneMapped: false, blending: THREE.NoBlending, transparent: false };
  const matA = new THREE.MeshBasicNodeMaterial(opts), matN = new THREE.MeshBasicNodeMaterial(opts);
  matN.colorNode = TSL.normalWorldGeometry; matA.name = 'ground-probe-albedo'; matN.name = 'ground-probe-normal';
  const proxy = new THREE.Mesh(o.mesh.geometry, matA); proxy.frustumCulled = false; proxy.matrixAutoUpdate = false; scene.add(proxy);
  const S = { ready: false, compiling: false, src: null, pos: null, last: new THREE.Vector3(1e9, 0, 0), t: -1e9, renders: 0, ms: 0, compiles: 0, dirty: true };
  const keep = new THREE.Color();
  const withTarget = (rt, fn) => {
    const prevRT = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha(), prevAuto = renderer.autoClear; renderer.getClearColor(keep);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0);
    try { return fn(); } finally { renderer.setRenderTarget(prevRT); renderer.setClearColor(keep, prevAlpha); renderer.autoClear = prevAuto; }
  };
  // the ground's colour node and its ride (a living land moves the vertices) are read live: a snow coat or a far ease laid on the ground later is in the next draw (one quiet recompile)
  const sync = () => {
    const gm = o.mesh.material; if (!gm?.isNodeMaterial || !gm.colorNode) return false;
    if (S.src !== gm.colorNode || S.pos !== (gm.positionNode ?? null)) {
      S.src = gm.colorNode; S.pos = gm.positionNode ?? null; S.changedAt = performance.now(); matA.colorNode = gm.colorNode; matA.positionNode = S.pos; matN.positionNode = S.pos; matA.needsUpdate = matN.needsUpdate = true; S.ready = false; S.dirty = true;
      /*
 * a surface-kit ground (every land-ground: surface-kit.js material) works its albedo out in its own setupDiffuseColor (a property its colorNode
 * reads), which this basic material never ran, so the probe drew the land black and every blade past the far match (16 to 40 m) took black: a band of near-black tufts to the meadow at ~70 m.
 * The probe now runs the ground's own setupDiffuseColor on its colour material (no lighting: still a basic material)
 */
      const own = gm.setupDiffuseColor, base = Object.getPrototypeOf(matA).setupDiffuseColor;
      if (own && own !== base) matA.setupDiffuseColor = function (b) { return own.call(this, b); }; else delete matA.setupDiffuseColor;
    }
    proxy.geometry = o.mesh.geometry; o.mesh.updateMatrixWorld?.(); proxy.matrixWorld.copy(o.mesh.matrixWorld);
    return true;
  };
  /*
 * the probe compiles only a ground that has settled, its colour node unchanged for o.quiet ms (1500) and the page's parts placed
 * (o.ready, else window.__lensPartsPlaced from sdk/src/lens/settled.js), so every load compiles the same one probe and Chrome's cache hits; until then have = 0 (the carpet draws as before)
 */
  const settledGround = () => probeMayCompile(globalThis.__loadHold, o.ready ?? globalThis.__lensPartsPlaced, performance.now() - (S.changedAt ?? 0), o.quiet ?? 1500);
  const place = (c) => { const cx = Math.round(c.x / texel) * texel, cz = Math.round(c.z / texel) * texel; cam.position.set(cx, c.y, cz); cam.lookAt(cx, c.y - 1, cz); cam.updateMatrixWorld(true); return [cx, cz]; };
  /*
 * the two compiles (colour, normal) ran at once, two compileAsync
 * calls open together in three r187 (the second finds the first's precompilation state finished: null), and a failure only cleared S.compiling, so update() tried again every frame. Now: through slice-pace budgetedCompile (r187 compileAsync awaits the meshlet prepareAsync before it reads the target, so withTarget around a raw call compiled for the wrong target: the likely null state; it
 * holds the target and the one compile lock), one after the other, and a failure waits 4 s for one retry, then the probe stops (have stays 0: the carpet draws as before) (compile-retry.js)
 */
  guardCompileAsync(renderer);
  const gate = createRetryGate({ retries: 1, backoffMs: 4000 });
  /*
 * what the probe owes the lift, read by
 * the cover's last stage (load-hold.js 'finish', globalThis.__liftOwed): 1 while it is drawn but not compiled, 0 once compiled or given up
 */
  const OWED = (globalThis.__liftOwed ??= new Map()), OWE_KEY = {}; OWED.set(OWE_KEY, { name: 'ground probe', owed: () => (S.used && !S.ready && !gate.stopped && !unasked() ? 1 : 0) });
  /*
 * a probe NOBODY ASKS FOR is no debt: its carpet hidden or taken off with the shader still to be made calls update() no more, and nothing else would ever pay it. Counted in frames the page
 * really drew (a slow card draws few), asked again it is owed again
 */
  const UNASKED = 120, unasked = () => drawnHooked() && drawnFrame() - S.askedAt > UNASKED;
  const compile = (c) => {
    if (!renderer.compileAsync) { S.ready = true; return; }
    if (!gate.canStart(performance.now())) return;
    place(c); gate.start(); S.compiling = true; const src = S.src, pos = S.pos;
    const one = (rt, mat) => { proxy.material = mat; return budgetedCompile(renderer, scene, cam, null, { target: rt, mrt: null, name: 'ground probe' }); };   /* slice-pace.js: awaits prepareAsync, holds the target through the compile, under the one compile lock */
    (async () => { await one(rtA, matA); await one(rtN, matN); })().then(() => { proxy.material = matA; gate.done(true, performance.now()); S.compiling = false; S.compiles++; S.dirty = true; S.ready = S.src === src && S.pos === pos; },   /* a ground that changed while its old shader compiled is not ready: drawn then, the new one was built inside the frame */
      (e) => { proxy.material = matA; gate.done(false, performance.now()); S.compiling = false; if (gate.stopped) U.have.value = 0;   /* gave up: no probe is drawn */ console.warn('ground probe' + (gate.stopped ? ' (gave up; the carpet draws as before)' : ' (one retry in 4 s)'), e); });
  };
  const api = {
    U, rtA, rtN,
    /** once a frame before the scene is drawn (the carpets call it; it redraws only when the eye moved, the ground changed or `every` passed, so a second carpet's call does nothing) */
    update(camera) {
      if (!sync()) { S.used = false; return; } const c = camera.position, now = performance.now(); S.used = true; S.askedAt = drawnFrame();
      if (!S.ready) { if (!settledGround()) return; compile(c); return; }
      const moved = Math.hypot(c.x - S.last.x, c.z - S.last.z) > move || Math.abs(c.y - S.last.y) > 3;
      if (!(S.dirty || moved || now - S.t > every)) return;
      const t0 = performance.now(), [cx, cz] = place(c);
      withTarget(rtA, () => { proxy.material = matA; renderer.clear(true, true, false); renderer.render(scene, cam); });
      withTarget(rtN, () => { proxy.material = matN; renderer.clear(true, true, false); renderer.render(scene, cam); });
      proxy.material = matA; U.centre.value.set(cx, cz); U.have.value = 1; S.last.copy(c); S.t = now; S.dirty = false; S.renders++; S.ms = performance.now() - t0;
    },
    invalidate() { S.dirty = true; },
    uv(xz) { const u0 = xz.sub(U.centre).div(U.size).add(0.5); return vec2(u0.x, float(1).sub(u0.y)); },
    /** 1 well inside the probe once it has been drawn, easing to 0 over its outer 10 % (nothing outside) */
    inside(xz) { const d = max(abs(xz.x.sub(U.centre.x)), abs(xz.y.sub(U.centre.y))).div(U.size.mul(0.5)); return float(1).sub(smoothstep(0.88, 0.98, d)).mul(U.have); },
    /** the mip level for a read at a distance from the eye: about 0.6 m across at 16 m, 1.25 m at 32 m, 2.5 m from 64 m (lod: a node or number, default by the distance to U.centre) */
    lodAt(xz) { return TSL.clamp(TSL.log2(TSL.length(xz.sub(U.centre)).div(16).max(1)).add(Math.log2(0.6 / texel)), 0, 4); },
    albedoAt(xz, lod = null) { return texture(rtA.texture, api.uv(xz)).level(lod ?? api.lodAt(xz)).rgb; },
    normalAt(xz, lod = null) { const n = texture(rtN.texture, api.uv(xz)).level(lod ?? api.lodAt(xz)).xyz; return TSL.normalize(n.add(vec3(0, 1e-4, 0))); },
    stats() { return { ready: S.ready, renders: S.renders, ms: +S.ms.toFixed(2), compiles: S.compiles, size, res, texel: +texel.toFixed(3) }; },
    dispose() { OWED?.delete(OWE_KEY); rtA.dispose(); rtN.dispose(); matA.dispose(); matN.dispose(); scene.remove(proxy); },
  };
  return api;
}

/** smoothstep on nodes or numbers */
const sstep = (TSL, a, b, x) => { const t = TSL.clamp(TSL.nodeObject(x).sub(a).div(TSL.nodeObject(b).sub(a)), 0, 1); return t.mul(t).mul(TSL.float(3).sub(t.mul(2))); };

/**
 * One material takes the ground past the far match. F: { probe, U: { cam (vec2 uniform), fmOn, fmFrom, fmTo, terrOn }, albedo (true: the colour eases to the ground's), terrain (0..1: the share of the terrain's
 * normal everywhere, null: the normal is left alone), face (the member writes its normal times faceDirection: the ground's is written the same way), jitter (a 0..1 node per row: the far colour's small value spread) }
 */
export function farMatchOver(env, mt, F) {
  const { TSL } = env, { mix, normalize, length, vec2, float, positionWorld, transformNormalToView, faceDirection } = TSL, U = F.U;
  if (!mt?.isNodeMaterial || mt.userData?.farMatch || (!F.albedo && F.terrain == null)) return false;
  const P = positionWorld, xz = vec2(P.x, P.z), dc = length(xz.sub(U.cam)), inside = F.probe.inside(xz), k = sstep(TSL, U.fmFrom, U.fmTo, dc).mul(U.fmOn).mul(inside);
  if (F.albedo && mt.colorNode) {
    const g = F.probe.albedoAt(xz), j = F.jitter ? float(1 - FAR.jitter / 2).add(TSL.nodeObject(F.jitter).mul(FAR.jitter)) : float(1);
    mt.colorNode = mix(TSL.nodeObject(mt.colorNode), g.mul(j), k);
  }
  if (F.terrain != null && mt.normalNode) {
    const gv = transformNormalToView(F.probe.normalAt(xz)), gN = F.face ? gv.mul(faceDirection) : gv;
    const w = float(1).sub(float(1).sub(float(F.terrain).mul(U.terrOn)).mul(float(1).sub(k.mul(FAR.farN)))).mul(inside);
    mt.normalNode = normalize(mix(TSL.nodeObject(mt.normalNode), gN, w));
  }
  mt.userData.farMatch = true; mt.needsUpdate = true;
  return true;
}

/*
 * in the fragment it ran on every blade pixel of a long lens's overdraw, about 5 ms of a 1080p frame;
 * vertex shader for the same reason). F as farMatchOver, and row(): { P, S } the row's root and shape (vertex stage). The ground's colour and normal at the root and the row's k travel as two FLAT varyings
 * (one value per blade: nothing to interpolate, nothing to extrapolate), so the fragment only mixes.
 */
export function farMatchRows(env, mt, F) {
  const { TSL } = env, { mix, normalize, length, vec2, vec4, float, Fn, varyingProperty, transformNormalToView, faceDirection } = TSL, U = F.U, pr = F.probe;
  if (!mt?.isNodeMaterial || mt.userData?.farMatch || !mt.positionNode || (!F.albedo && F.terrain == null)) return false;
  const vA = varyingProperty('vec4', 'cpFa'), vN = varyingProperty('vec4', 'cpFn'), vF = varyingProperty('vec4', 'cpFf'), pn = mt.positionNode, FO = F.albedo && F.follow ? F.follow : null;
  mt.positionNode = Fn(() => {
    const { P, S } = F.row(), xz = vec2(P.x, P.z).toVar(), dc = length(xz.sub(U.cam)), ins = pr.inside(xz).toVar(), k = sstep(TSL, U.fmFrom, U.fmTo, dc).mul(U.fmOn).mul(ins).toVar();
    if (F.albedo) { const ga = pr.albedoAt(xz).toVar(), j = float(1 - FAR.jitter / 2).add(TSL.fract(S.z.mul(71.13).add(S.w.mul(13.7))).mul(FAR.jitter));
      /*
 * a carpet that can follow the land eases far away to the colour its own near blades have on average, the member's far palette
 * taken toward the ground by the follow amount, never to the raw ground under it, which is the
 * land's own green (blue-green on the default field) and stood out as a band between the near grass and the meadow
 */
      const dU = FO && U.eye ? ringDistance(TSL, U, TSL.vec3(P.x, P.y, P.z)) : dc, undo = FO ? float(1).div(float(1).sub(U.under.mul(U.fmOn).mul(FO.undo ?? 1).mul(float(1).sub(sstep(TSL, 3, U.underTo, dU)))).max(0.2)).toVar() : null, tgt = FO ? FO.mean.add(ga.mul(undo).sub(FO.mean).mul(FO.k.mul(ins))) : ga;
      vA.assign(vec4(tgt.mul(j), k));
      /*
 * the blade's own gradient (dark base, light tip) times the ground's albedo at its root over the member's mean colour, so the blade's mean is the
 * ground's; the probe holds the ground as drawn, darker near the eye under the blades (underBlades), which is divided back out here. F.follow: { k (uniform 0..1, the knob), mean (vec3 uniform), undo (uniform: 1 while the ground holds this carpet's darkening) }
 */
      if (FO) { const r = TSL.clamp(ga.mul(undo).div(FO.mean.max(0.004)), 0.2, 4); vF.assign(vec4(r, FO.k.mul(ins))); } }
    if (F.terrain != null) { const w = float(1).sub(float(1).sub(float(F.terrain).mul(U.terrOn)).mul(float(1).sub(k.mul(FAR.farN)))).mul(ins); vN.assign(vec4(transformNormalToView(pr.normalAt(xz)), w)); }
    return pn;
  })();
  if (F.albedo && mt.colorNode) { const a = varyingProperty('vec4', 'cpFa'), c0 = TSL.nodeObject(mt.colorNode), f = FO ? varyingProperty('vec4', 'cpFf') : null, c1 = f ? c0.mul(mix(TSL.vec3(1), f.xyz, f.w)) : c0; mt.colorNode = mix(c1, a.xyz, a.w); }
  if (F.terrain != null && mt.normalNode) { const n = varyingProperty('vec4', 'cpFn'), gN = F.face ? n.xyz.mul(faceDirection) : n.xyz; mt.normalNode = normalize(mix(TSL.nodeObject(mt.normalNode), gN, n.w)); }
  mt.userData.farMatch = true; mt.needsUpdate = true;
  return true;
}

// THROUGH LIGHT: The carpet lights itself (no shadow terms reach it), so its blades add the key from the LIGHT BUS seen through them to their emissive: a forward lobe (-V.L)^3 when the eye looks toward the sun and a wrapped diffuse through the face turned from it, tinted (0.95, 1, 0.42), 1.7 near to 0.25 past 120 m. The same formula as rig.js throughLight; the bus is read through two uniforms of this module that syncThrough copies each frame from the page's bus (globalThis lens.lightBus), so the carpet needs neither rig.js nor the bus at build time: before a bus exists the key is black (no light through, as before).
const TH = new WeakMap();
const thruU = (THREE, TSL) => { let u = TH.get(THREE); if (!u) { u = { key: TSL.uniform(new THREE.Color(0, 0, 0)), keyDir: TSL.uniform(new THREE.Vector3(0, 1, 0)), have: false }; TH.set(THREE, u); } return u; };
/*
 * copy the page's light bus into the through-light uniforms (once a frame; cheap): true when there is a bus. Where the KEY carries the light through blades (rig.js adoptPhotoLight's
 * sheen back term, bus.throughByKey: the carpet receives the key's shadow) the key here stays
 * black: one light through, shadowed
 */
export function syncThrough(THREE, TSL) {
  const u = thruU(THREE, TSL), bus = globalThis[Symbol.for('lens.lightBus')]?.get?.(THREE); if (!bus?.U) return false;
  u.key.value.copy(bus.U.key.value);
  u.keyDir.value.copy(bus.U.keyDir.value); u.have = true; return true;
}
/** the light through a blade (a vec3 to add to emissive, times the blade's colour): o { normal (world, default normalWorld), power 3, wrap 0.4, forward 0.85, transNear 1.7, transFar 0.25, near 12, far 120 } */
export function throughBlade(THREE, TSL, o = {}) {
  const u = thruU(THREE, TSL), { normalize, cameraPosition, positionWorld, mix, float, smoothstep, distance, pow, clamp, dot, vec3 } = TSL, n = o.normal ?? TSL.normalWorld;
  const V = normalize(cameraPosition.sub(positionWorld)), L = u.keyDir, trans = mix(float(o.transNear ?? 1.7), float(o.transFar ?? 0.25), smoothstep(o.near ?? 12, o.far ?? 120, distance(cameraPosition, positionWorld)));
  const fw = o.forward ?? 0.85, wr = o.wrap ?? 0.4, fwd = pow(clamp(dot(V.negate(), L), 0, 1), o.power ?? 3).mul(trans), diff = clamp(dot(n.negate(), L).add(wr).div(1 + wr), 0, 1);
  return vec3(u.key).mul(vec3(0.95, 1, 0.42)).mul(fwd.mul(fw).add(diff.mul(1 - fw)));
}

/*
 * the distance the ring effects (the ground's darkening under the blades, a card's contrast) read. It is the EYE's distance when the carpet knows the eye
 * (U.eye, U.eyeK: the height counts in an orbit view, not in a walk), else the old ground distance from the focus. From a high orbit eye the focus-centred distance drew a dark pool round the focus
 * (the full 0.45 under the blades there, 0.2 at 50 m) where no blade stands over the ground at that eye distance. P: a vec3 node (x, y, z)
 */
export function ringDistance(TSL, U, P) {
  const { length, vec2, vec3 } = TSL;
  if (!U.eye) return length(vec2(P.x.sub(U.cam.x), P.z.sub(U.cam.y)));
  return length(vec3(P.x.sub(U.eye.x), P.y.sub(U.eye.y).mul(U.eyeK ?? 0), P.z.sub(U.eye.z)));
}

/** The ground's colour under a carpet, darker near the eye where the blades stand over it (U: { cam, under, underTo, fmOn }; cover: a 0..1 node, how much carpet stands there; 1 without one) */
export function underBlades(TSL, colour, U, cover = null) {
  const { float, positionWorld } = TSL, dc = ringDistance(TSL, U, positionWorld);
  const dark = U.under.mul(U.fmOn).mul(cover ?? float(1)).mul(float(1).sub(sstep(TSL, 3, U.underTo, dc)));
  return TSL.nodeObject(colour).mul(float(1).sub(dark));
}

// CENTROID (lesson 7.1): three's varyingProperty has no interpolation of its own, so the names registered here are given @interpolate(perspective, centroid) when a shader is built. A varying is one
// NodeVarying per name in a shader, so marking it from whichever node builds it is enough. Patched once per three build; idempotent.
// The same hook marks FLAT varyings (one value per primitive: the far match's per-row values).
const CENTROID = new Set(), FLAT = new Set(['cpFa', 'cpFn', 'cpFf']);
let patched = null;
export function centroidVaryings(TSL, names) {
  for (const n of names) CENTROID.add(n);
  const proto = Object.getPrototypeOf(TSL.varyingProperty('float', 'cpProbe'));
  if (patched === proto) return CENTROID.size;
  const gen = proto.generate;
  proto.generate = function (builder, ...rest) {
    const out = gen.call(this, builder, ...rest);
    const flat = FLAT.has(this.name), cen = CENTROID.has(this.name);
    if (this.varying === true && this.name && (flat || cen)) {
      const v = builder.getVaryingFromNode(this, this.name);
      if (v && !v.interpolationType) { if (flat) { v.interpolationType = 'flat'; v.interpolationSampling = null; } else { v.interpolationType = 'perspective'; v.interpolationSampling = 'centroid'; } }
    }
    return out;
  };
  patched = proto;
  return CENTROID.size;
}
/** the carpet's colour, normal and shape varyings (every member's, the card's, the shell's, the tint's and the far match's jitter) */
export const CARPET_VARYINGS = ['tuftM', 'tuftN', 'tuftS', 'tuftT', 'tuftU', 'cardG', 'cardHu', 'cardN', 'cardSd', 'cardUV', 'crpM', 'crpN', 'crpPart', 'crpR', 'crpS', 'crpU', 'crpV', 'flrA', 'flrC', 'flrF', 'flrH', 'flrM', 'flrN', 'flrPart', 'flrR', 'flrS', 'flrV',
  'mmAt', 'mmF', 'mmH', 'mmHu', 'mmN', 'mmS', 'shDot', 'shK', 'shKeep', 'shRel', 'cpTint'];

// ================================================================================================ A MEMBER'S FAR PALETTE What a member shows from afar, as a few linear colours with weights, read from its live uniforms (so a palette pick or a recolour is in the next read): the ground tint map (carpet-cover.js) bakes them into its cells. A member may give its own (m.farColours(Um) -> [{ c: THREE.Color, w }]); otherwise by what its material holds: a mesh member its mean vertex colour times its tint, recoloured toward its palette sets by its amount (one entry a set: a reef stays several colours); a flower its petals (own toward the sets) and its foliage; a grass tuft its two beds' mid and tip; anything else the mean of its colour uniforms that are not black.
const lumOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
export function farPaletteOf(m, Um) {
  if (typeof m?.farColours === 'function') { try { const r = m.farColours(Um); if (r?.length) return r; } catch { /* the reads below */ } }
  const C = (u) => (u?.value?.isColor ? u.value : null), V = (u, d) => (typeof u?.value === 'number' ? u.value : d);
  if (!Um) return [];
  if (C(Um.avg)) {
    const own = C(Um.avg).clone(); if (C(Um.tint)) own.multiply(C(Um.tint)); const a = Math.min(1, V(Um.amount, 0)), n = Math.max(1, Math.round(V(Um.nSets, 1)));
    return a > 0.02 && Array.isArray(Um.fc) ? Array.from({ length: Math.min(n, Um.fc.length) }, (_, i) => ({ c: own.clone().lerp(C(Um.fc[i]), a), w: 1 / n })) : [{ c: own, w: 1 }];
  }
  if (C(Um.own) && C(Um.stem)) {
    const a = Math.min(1, V(Um.amount, 1)), n = Math.max(1, Math.round(V(Um.nSets, 1))), pet = Array.isArray(Um.fc) ? Array.from({ length: Math.min(n, Um.fc.length) }, (_, i) => ({ c: C(Um.own).clone().lerp(C(Um.fc[i]), a), w: 0.45 / n })) : [{ c: C(Um.own).clone(), w: 0.45 }];
    return [...pet, { c: C(Um.leafC ?? Um.stem).clone().lerp(C(Um.stem), 0.4), w: 0.55 }];
  }
  if (C(Um.a1) && C(Um.b1)) return [{ c: C(Um.a1).clone().lerp(C(Um.a2) ?? C(Um.a1), 0.4), w: 0.5 }, { c: C(Um.b1).clone().lerp(C(Um.b2) ?? C(Um.b1), 0.4), w: 0.5 }];
  const all = []; for (const u of Object.values(Um)) for (const x of Array.isArray(u) ? u : [u]) { const c = C(x); if (c && lumOf(c) > 0.004) all.push(c); }
  if (!all.length) return [];
  const mean = all.reduce((s, c) => s.add(c), all[0].clone().setRGB(0, 0, 0)).multiplyScalar(1 / all.length); return [{ c: mean, w: 1 }];
}

// The same rule as the far match above, for every kind the service holds: far away a thing is the ground's colour. Beyond its far size an instance hands its colour to the ground it stands on instead of vanishing: a compute pass splats each instance's cover (pi r^2 x cover) into a world grid in four size bands (ground cover | shrubs | trees | big things): coverage, coverage-weighted colour (Cd) and the average radius / far size. groundNode(base) mirrors the instances' own fade per band (the same screen-size formula, quality and budget), as a tint or a fine world-locked speckle (~1.5 px) blended across two scales so it never jumps. The splat re-runs only after add / update / remove, at most every rebuildEvery s (cost scales with what moves). Movers (life, wind-blown things) should register with far: false. const fm = createFarMerge({ THREE, TSL, renderer, cull, U, K, bounds: { x0, z0, size }, res }) (lod-service.js makes it; lod.far) ground.colorNode = fm.groundNode(baseColour) fm.update(K, dt) once a frame (the service calls it)
export const FAR_BANDS = [0.35, 1.5, 5];        // band edges by world radius (m)

export function createFarMerge({ THREE, TSL, renderer, cull, U, K, bounds = { x0: -1000, z0: -1000, size: 2000 }, res = 256, rebuildEvery = 0.5 }) {
  const { Fn, If, uniform, storage, float, int, uint, vec2, vec3, vec4, ivec2, max, min, clamp, floor, select, length, smoothstep,
    mix, step, fract, sin, dot, log2, exp2, atomicAdd, atomicLoad, atomicStore, instanceIndex, texture, textureStore, positionWorld } = TSL;
  const cells = res * res, NB = 4, CH = 5, COV = 4096, RAT = 256, cellArea = (bounds.size / res) ** 2;
  // acc[((band x res^2 + z x res + x) x CH) + ch], atomic u32 fixed point: ch 0-2 Cd x cover x COV, ch 3 cover x COV (to 4 per instance), ch 4 (radius / far size) x RAT x cover
  const accAttr = new THREE.StorageBufferAttribute(new Uint32Array(cells * NB * CH), 1), acc = storage(accAttr, 'uint', cells * NB * CH).toAtomic().setName('lodFarAccBuf');
  const mkTex = () => { const t = new THREE.StorageTexture(res * 2, res * 2); t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
  const texA = mkTex(), texB = mkTex();   // band b in tile (b % 2, b / 2): texA = Cd + cover (0..4), texB.r = far ratio (m per px)
  const S = { x0: uniform(bounds.x0), z0: uniform(bounds.z0), size: uniform(bounds.size), count: uniform(0, 'uint'), speckle: uniform(K.speckle), strength: uniform(K.farStrength) };
  const { pos, quat, kinds } = cull.buffers, KR = cull.KIND_ROWS;
  const splatNode = Fn(() => {
    const i = instanceIndex;
    If(i.lessThan(S.count), () => {
      const qk = quat.element(i).toVar();
      If(qk.w.greaterThanEqual(0), () => {
        const row = int(qk.w).mul(KR).toVar(), c7 = kinds.element(row.add(7)).toVar();
        If(c7.w.greaterThan(0), () => {
          const ps = pos.element(i).toVar(), b = kinds.element(row), farPx = max(kinds.element(row.add(2)).x, float(0.5));
          const c = ps.xyz.add(qrot(TSL, quatOf(TSL, qk), b.xyz.mul(ps.w))), rw = b.w.mul(ps.w).toVar();
          const gx = int(floor(c.x.sub(S.x0).div(S.size).mul(res))), gz = int(floor(c.z.sub(S.z0).div(S.size).mul(res)));
          If(gx.greaterThanEqual(0).and(gz.greaterThanEqual(0)).and(gx.lessThan(res)).and(gz.lessThan(res)), () => {
            const band = select(rw.lessThan(FAR_BANDS[0]), int(0), select(rw.lessThan(FAR_BANDS[1]), int(1), select(rw.lessThan(FAR_BANDS[2]), int(2), int(3))));
            const cov = min(rw.mul(rw).mul(Math.PI).mul(c7.w).div(cellArea), float(4)).mul(COV), base = uint(band.mul(cells).add(gz.mul(res)).add(gx)).mul(CH).toVar();
            atomicAdd(acc.element(base), uint(c7.x.mul(cov))); atomicAdd(acc.element(base.add(1)), uint(c7.y.mul(cov))); atomicAdd(acc.element(base.add(2)), uint(c7.z.mul(cov)));
            atomicAdd(acc.element(base.add(3)), uint(cov)); atomicAdd(acc.element(base.add(4)), uint(min(rw.div(farPx), float(40)).mul(RAT).mul(cov.div(COV))));
          });
        });
      });
    });
  })().computeKernel([64]);
  const resolveNode = Fn(() => {
    const id = instanceIndex;
    If(id.lessThan(uint(cells * NB)), () => {
      const band = int(id.div(cells)), cellI = int(id.mod(cells)), base = id.mul(CH).toVar();
      const r = float(atomicLoad(acc.element(base))).toVar(), g = float(atomicLoad(acc.element(base.add(1)))).toVar(), bl = float(atomicLoad(acc.element(base.add(2)))).toVar();
      const cv = float(atomicLoad(acc.element(base.add(3)))).toVar(), ra = float(atomicLoad(acc.element(base.add(4)))).toVar();
      for (let j = 0; j < CH; j++) atomicStore(acc.element(base.add(j)), uint(0));
      const inv = float(1).div(max(cv, float(1))), tx = cellI.mod(res).add(band.mod(2).mul(res)), ty = cellI.div(res).add(band.div(2).mul(res));
      textureStore(texA, ivec2(tx, ty), vec4(r.mul(inv), g.mul(inv), bl.mul(inv), cv.div(COV)));
      textureStore(texB, ivec2(tx, ty), vec4(ra.mul(inv).mul(COV / RAT), 0, 0, 1));
    });
  })().compute(cells * NB);
  const hash2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
  /** the ground's colour with the far kinds merged in: base is the ground's own colour node */
  function groundNode(base, { position = positionWorld } = {}) {
    return Fn(() => {
      const p = position, col = vec3(base).toVar(), g = p.xz.sub(vec2(S.x0, S.z0)).div(S.size);
      const inB = step(0, g.x).mul(step(0, g.y)).mul(step(g.x, 1)).mul(step(g.y, 1)), gc = clamp(g, 0.5 / res, 1 - 0.5 / res).mul(0.5);
      const d = max(length(p.sub(U.camMain)), float(0.01)), k = cull.U.projScale.mul(cull.U.quality).mul(cull.U.bias).mul(2).div(d);
      const fp = log2(d.div(cull.U.projScale).mul(1.5)), lo = floor(fp), fr = fp.sub(lo), s0 = exp2(lo), s1 = exp2(lo.add(1));
      for (let band = 0; band < 4; band++) {
        const uv = gc.add(vec2((band % 2) * 0.5, Math.floor(band / 2) * 0.5)), a = texture(texA, uv), b = texture(texB, uv);
        const w = float(1).sub(smoothstep(1, U.farFade, b.x.mul(k))), cov = min(a.w, float(1)).mul(w).mul(S.strength).mul(inB).toVar();
        const n = mix(hash2(floor(p.xz.div(s0)).add(band * 17)), hash2(floor(p.xz.div(s1)).add(band * 17 + 7)), fr);
        col.assign(mix(col, a.xyz, clamp(mix(cov, step(n, cov.mul(1.15)).mul(min(cov.mul(3), float(1))), S.speckle), 0, 1)));
      }
      return col;
    })();
  }
  let since = 1e9;
  const api = {
    dirty: true, groundNode, texA, texB, uniforms: S, builds: 0,
    update(knobs, dt = 1 / 60) {
      S.speckle.value = knobs.speckle; S.strength.value = knobs.farStrength; since += dt;
      if (!api.dirty || since < rebuildEvery || !cull.highWater) return;
      S.count.value = cull.highWater; renderer.compute(splatNode, Math.max(64, Math.ceil(cull.highWater / 64) * 64)); renderer.compute(resolveNode);
      api.dirty = false; since = 0; api.builds++;
    },
    dispose() { texA.dispose(); texB.dispose(); },
  };
  return api;
}
