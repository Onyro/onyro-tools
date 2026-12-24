// land-warm.js: what every MATERIAL tile of the Land surface picker needs before it may touch the land: the sky in its mirror and a warm pipeline. Shared by land-obsidian.js and land-stack.js. const W = await prepareLandMaterial({ THREE, TSL, renderer, scene, camera, material, envSize }) -> { refreshSky(), stats: the home world does the same from its atmosphere kit); a scene with no dome gets a horizon-to-zenith gradient. material.envMap = the cube, pre-filtered by three (needsPMREMUpdate). refreshSky() renders it again (a Look change); a still scene never pays for it. warm renderer.compileAsync on a proxy GROUP with the real scene as the 3rd argument, opaque only (never a transparent object), then the proxy is drawn for two frames in the page's own frame path, so the swap onto the land finds the pipeline ready. Every step is try/caught: a failure leaves the land as it was. the compile now runs under the state the page REALLY draws the scene in (its scene pass's target, MRT, samples and call depth: carpet-warm.js drawStates and warmAsync, one representative state, the first one seen), not the canvas; a page that never draws the scene through a target falls back to the current state as before. the same geometry, shadow flags, count and winding), for every state the page draws the scene in, and reports ready only when each pipeline's GPU object exists (never on the promise alone). The reveal gate (sdk/src/lens/reveal-warm.js) waits for it.
import { drawStates, warmAsync } from '../recipes/carpet-warm.js';
import { retireAfter } from '../trace/trace-life.js';
const now = () => globalThis.performance.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => { let d = false; const go = () => { if (!d) { d = true; r(); } }; if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); setTimeout(go, 100); });

/** what three's render-object cache key reads from a mesh beside its material (RenderObject.getMaterialCacheKey / getGeometryCacheKey / getDynamicCacheKey, three 0.187): two meshes with equal parts and the
 *  same material, scene, camera and render state share one node build, one WGSL and one pipeline */
export function drawKeyParts(mesh, material = mesh?.material) {
  const g = mesh?.geometry, A = g?.attributes ?? {}, M = g?.morphAttributes ?? {};
  const attrs = Object.keys(A).sort().map((n) => n + ':' + (A[n]?.itemSize ?? 0) + (A[n]?.normalized ? 'n' : '')).join(',');
  mesh?.updateMatrixWorld?.();
  return { material: material?.uuid ?? null, attrs, morph: Object.keys(M).sort().map((n) => n + ':' + M[n].map((a) => a.id).join('.')).join(','), receiveShadow: !!mesh?.receiveShadow, castShadow: !!mesh?.castShadow,
    instanced: !!mesh?.isInstancedMesh, batched: !!mesh?.isBatchedMesh, skinned: !!mesh?.skeleton, count: mesh?.count ?? 1, flip: (mesh?.matrixWorld?.determinant?.() ?? 1) < 0 };
}
export const drawKeyOf = (mesh, material) => JSON.stringify(drawKeyParts(mesh, material));
const shapeKey = (mesh) => { const p = drawKeyParts(mesh); delete p.material; return JSON.stringify(p); };
/*
 * A RETRY MAKES NO NEW GPU OBJECTS. holdLandGround asks up to three warms of the same material, and the page
 * races each with its own deadline, so a warm that ran past it was still compiling while the next one started: every attempt made new stand-ins, and three made new render objects and bind groups (the
 * ground's 18 textures and samplers) for each, per draw state. Now one stand-in per (material, shape, geometry) for the material's life (PROXIES, weak), and one warm per material at a time
 * (INFLIGHT): a second ask while one runs joins it. LAND_WARM { warms, joined, proxiesMade, proxiesReused }
 */
export const LAND_WARM = (globalThis.__landWarmStats ??= { warms: 0, joined: 0, proxiesMade: 0, proxiesReused: 0 });
const PROXIES = new WeakMap(), INFLIGHT = new WeakMap();
const WARMED_RTS = new WeakMap();
/** fix-devlost-2: a material's warm is over (swapped in, held back or replaced): its stand-ins are let go (their render objects and bind groups go with them) */
export function releaseLandWarm(material) { if (material && PROXIES.delete(material)) LAND_WARM.released = (LAND_WARM.released ?? 0) + 1; INFLIGHT.delete(material); }
/** the stand-in of `like` for `material`, made once and reused by every later warm of that material (its matrix refreshed) */
export function landProxy(THREE, like, material) {
  let M = PROXIES.get(material); if (!M) PROXIES.set(material, (M = new Map()));
  const k = shapeKey(like) + '|' + (like.geometry?.uuid ?? ''), p = M.get(k);
  if (p) { LAND_WARM.proxiesReused++; like.updateMatrixWorld?.(); p.matrix.copy(like.matrixWorld); p.matrixWorld.copy(like.matrixWorld); return p; }
  const m = warmProxyFor(THREE, like, material); M.set(k, m); LAND_WARM.proxiesMade++; return m;
}

/** a stand-in three keys exactly like `like` drawn with `material`: the SAME geometry object (attribute set, sizes, normalisation), the same shadow flags, draw count and winding; never culled (compileAsync
 *  culls by the frustum), placed where `like` is (its world matrix), out of every scene (it only goes to compileAsync) */
export function warmProxyFor(THREE, like, material) {
  const m = new THREE.Mesh(like.geometry, material); m.name = (like.name || 'mesh') + ' (warm)';
  m.receiveShadow = !!like.receiveShadow; m.castShadow = !!like.castShadow; m.frustumCulled = false; m.renderOrder = like.renderOrder ?? 0; m.layers.mask = like.layers?.mask ?? m.layers.mask;
  if (like.count != null) m.count = like.count;
  like.updateMatrixWorld?.(); m.matrixAutoUpdate = false; m.matrix.copy(like.matrixWorld); m.matrixWorld.copy(like.matrixWorld);
  m.userData = { ...(like.userData ?? {}), warmProxy: true }; return m;
}

/*
 * fix-stage2. The warm FOUND the state the page draws in by
 * watching four frames for a render of the scene; while the cover holds the load those frames did not draw the scene (or drew it late), so the warm compiled under the canvas state, a key the real draw
 * never uses (the scene pass's target, MRT and call depth 1). The real state is KNOWN, not guessed: three's PassNode.updateBefore draws the scene with its own render target, MRT, context, lighting
 * and layers, nested inside the post pipeline's quad (call depth 1). passDrawState builds exactly that state from the page's scene pass (BUILD.scenePass(): web/build.js), configured as
 * PassNode.compileAsync does (samples, size, output type) so a warm before the first frame keys like the draw; realDrawStates adds it to whatever was seen. No pass known and nothing seen: no state
 * (ok false, never a canvas guess).
 */
const passSize = (THREE) => (THREE?.Vector2 ? new THREE.Vector2() : { width: 0, height: 0, set(w, h) { this.width = w; this.height = h; return this; }, floor() { this.width = Math.floor(this.width); this.height = Math.floor(this.height); return this; } });
/** the state the page's scene pass draws the scene in (three 0.187 PassNode.updateBefore) -> { rt, mrt, depth: 1, ctx, lighting, mask, from: 'scene-pass' } | null */
export function passDrawState(pass, renderer, camera, THREE = null) {
  const rt = pass?.renderTarget; if (!rt || !renderer) return null;
  try { rt.samples = pass.options?.samples === undefined ? renderer.samples ?? rt.samples : pass.options.samples; } catch (e) { /* a frozen target keeps its own */ }
  try { if (renderer.getOutputBufferType && rt.texture) rt.texture.type = renderer.getOutputBufferType(); } catch (e) { /* the type stays */ }
  try { const s = passSize(THREE); renderer.getDrawingBufferSize?.(s); const w = s.width ?? s.x, h = s.height ?? s.y; if (w > 0 && h > 0) pass.setSize?.(w, h); } catch (e) { /* the size stays */ }
  let ctx = renderer.contextNode; try { if (pass.contextNode != null && typeof pass._getContextNode === 'function') ctx = pass._getContextNode(renderer); } catch (e) { ctx = renderer.contextNode; }
  return { rt, mrt: (typeof pass.getMRT === 'function' ? pass.getMRT() : pass._mrt) ?? null, depth: 1, ctx, lighting: pass.lighting ?? renderer.lighting, mask: pass._layers?.mask ?? camera?.layers?.mask, from: 'scene-pass' };
}
const pageScenePass = () => { const B = globalThis.BUILD; return typeof B?.scenePass === 'function' ? B.scenePass() : null; };
/** the states to warm under: the ones seen drawn (drawStates, up to `tries` looks) and the scene pass's own state (passDrawState) -> { states, from: 'seen' | 'scene-pass' | 'seen+scene-pass' | 'none', pass } */
export async function realDrawStates({ THREE = null, renderer, scene, camera, scenePass = pageScenePass, observe = drawStates, tries = 3, over = () => false } = {}) {
  let seen = []; for (let i = 0; i < tries && !seen.length && !over(); i++) seen = await observe(renderer, scene, camera).catch(() => []);
  let pass = null; try { pass = scenePass?.() ?? null; } catch (e) { pass = null; }
  const ps = pass ? passDrawState(pass, renderer, camera, THREE) : null, states = [...seen];
  if (ps) { const same = states.find((s) => s.rt === ps.rt && s.mrt === ps.mrt && s.depth === ps.depth); if (same) same.from = 'scene-pass'; else states.push(ps); }
  return { states, pass: !!pass, from: seen.length && ps ? 'seen+scene-pass' : seen.length ? 'seen' : ps ? 'scene-pass' : 'none' };
}

/** every pipeline three makes or finds for a render object, to listeners (one wrapper per renderer): (ro, pipeline) */
const PW = Symbol.for('lens.pipewatch');
export function watchPipelines(renderer, fn) {
  const pipes = renderer?._pipelines; if (!pipes?.getForRender) return { stop() {} };
  let W = pipes[PW]; if (!W) { const g0 = pipes.getForRender; W = pipes[PW] = new Set(); pipes.getForRender = function (ro, promises) { const pl = g0.call(this, ro, promises); if (W.size) for (const f of [...W]) { try { f(ro, pl); } catch (e) { /* a listener's fault stays its own */ } } return pl; }; }
  W.add(fn); return { stop() { W.delete(fn); } };
}

/** the meshes that draw the ground's material now: the one land's tiles (land-surface.js 'land-one-tile', they follow ground.material) and the ground grid itself while it is shown */
export function landDrawers(scene, ground, material = ground?.material) {
  const out = []; scene?.traverse?.((o) => { if (o.isMesh && o.material === material && !o.userData?.warmProxy && (o === ground || o.userData?.landOne || o.userData?.landTile)) out.push(o); });
  if (ground && !out.includes(ground)) out.push(ground); return out;
}

/** THE LAND GROUND, WARM BEFORE IT IS SHOWN: call it after the new material is final (its coats on), before `ground.material = material`. Resolves { ok, ms, kb, pipelines, states, proxies, keys, error? };
 *  ok only when every pipeline made for the stand-ins has its GPU object (or ok false: an error, a failed compile, or the deadline). gate: the reveal gate (track(name, promise)); after the swap it watches the
 *  first real draws of the land with this material and notes sameKey (each drawn pipeline is one the warm made) and readyAtDraw. */
/*
 * fix3-load-land: NO WAIT HERE ENDS AS A YES.
 * - the whole warm has ONE deadline (deadlineMs, 40 s, under the cover's 60 s cap and the reveal gate's 60 s, so a slow compile ends 'failed' before the gate's own timeout, never after it): a compileAsync
 * or a draw-state probe that never settles resolves { ok: false, error: 'deadline' } at it (the caller swaps anyway; the gate records it as not warm);
 * - the one land's tiles not in after waitTilesMs: the grid that draws meanwhile is still warmed (it is on screen), but the result is ok: false ('the land tiles were not in'): the tiles' own key is not warm;
 * - no draw state seen (drawStates [] three times): ok false ('no draw state seen'), the compile under the canvas state is only a guess;
 * - after the swap a first real draw with a pipeline the warm did not make (sameKey false) turns the gate's record to 'failed' (gate.miss)
 */
export function warmLandGround({ THREE, renderer, scene, camera, ground, material, gate = null, name = 'land ground', deadlineMs = 40000, waitTilesMs = 20000, later = (f, ms) => setTimeout(f, ms), scenePass = pageScenePass } = {}) {
  { const f = material ? INFLIGHT.get(material) : null; if (f && !f.done) { LAND_WARM.joined++; return f.run; } }   /* fix-devlost: one warm of a material at a time; a retry asked while it runs joins it */
  LAND_WARM.warms++; const F = material ? { run: null, done: false } : null;
  const t0 = now(), backend = renderer?.backend, old = ground?.material, warmed = new Set(), NS = renderer?.[Symbol.for('lens.nostall')];
  const kbOf = (p) => Math.round(((p?.vertexProgram?.code?.length ?? 0) + (p?.fragmentProgram?.code?.length ?? 0)) / 1024);
  let watch = null, over = false;
  const inner = (async () => {
    if (!renderer?.compileAsync || !ground || !material || !scene || !camera) return { ok: false, error: 'nothing to warm' };
    let likes = landDrawers(scene, ground, old);   /* the one land's tiles come a few frames after the grid (land-surface.js is made on a tick): wait for them, bounded */
    while (globalThis.__oneLand && !likes.some((o) => o.userData?.landOne) && now() - t0 < waitTilesMs && !over) { await nextFrame(); likes = landDrawers(scene, ground, ground.material === old ? old : ground.material); }
    if (over) return { ok: false, error: 'deadline' };
    const tilesMissing = !!globalThis.__oneLand && !likes.some((o) => o.userData?.landOne);
    const bySig = new Map(); for (const l of likes) { if (l === ground && globalThis.__oneLand && likes.length > 1) continue; const k = shapeKey(l); if (!bySig.has(k)) bySig.set(k, l); }   /* one stand-in per distinct key; the hidden grid only when nothing else draws */
    const proxies = [...bySig.values()].map((l) => landProxy(THREE, l, material)), group = new THREE.Group(); for (const p of proxies) group.add(p);   /* fix-devlost: the same stand-ins on a retry */
    watch = watchPipelines(renderer, (ro, pl) => { if (pl && ro?.material === material && proxies.includes(ro.object)) warmed.add(pl); });
    let r = null, states = [], stateFrom = 'none';   /* fix-devlost-2: the tiles get up to 20 s (8 s failed every heavy load: they come on a tick after the grid); the states warmed are kept for the miss check */
    try {
      { const RS = await realDrawStates({ THREE, renderer, scene, camera, scenePass, over: () => over }); states = RS.states; stateFrom = RS.from; }   /* fix-stage2: the scene pass's own state, plus what was seen drawn (load-2: three looks) */
      if (over) return { ok: false, error: 'deadline' };
      const go = () => warmAsync(renderer, group, { scene, camera, states, deadlineMs: Math.max(1000, deadlineMs - (now() - t0)) });   /* fix4-stage1: its own compile bounded by what is left of this one deadline */   /* states [] -> the renderer's current state (warmAsync's own fallback; reported as not warm below) */
      r = NS?.urgentAsync ? await NS.urgentAsync(go) : await go();   /* urgent: the pipe budget starts it at the front, not behind the background compiles */
    } catch (e) { r = { error: String(e?.message ?? e).slice(0, 200) }; } finally { watch?.stop(); }
    const list = [...warmed], kb = list.reduce((m, p) => Math.max(m, kbOf(p)), 0);
    if (r?.error || !list.length) return { ok: false, error: r?.error ?? 'no pipeline was made for the stand-ins', ms: Math.round(now() - t0), proxies: proxies.length, states: states.length };
    /* READY, not resolved: the budget may still hold a start, a compile may fail; each pipeline's GPU object must exist */
    const st = (p) => { const d = backend.get(p); return d?.error === true ? 'failed' : d?.pipeline !== undefined ? 'ready' : 'open'; };
    while (list.some((p) => st(p) === 'open') && now() - t0 < deadlineMs && !over) await sleep(100);
    const states2 = list.map(st), out = { ok: states2.every((s) => s === 'ready') && !tilesMissing && states.length > 0, ms: Math.round(now() - t0), kb, pipelines: list.length, failed: states2.filter((s) => s === 'failed').length, open: states2.filter((s) => s === 'open').length,
      states: states.length, stateFrom, proxies: proxies.length, renders: r?.renders ?? 0, keys: list.map((p) => p.cacheKey), tilesMissing };
    if (!out.ok) out.error = out.failed ? 'a land ground pipeline failed to compile' : out.open ? 'the deadline passed with the land ground still compiling' : tilesMissing ? 'the land tiles were not in after ' + Math.round(waitTilesMs / 1000) + ' s: only the grid was warmed' : 'no draw state: no scene pass known and no draw of the scene seen (the canvas state would be a guess)';
    WARMED_RTS.set(out, new Set(states.map((st) => st.rt ?? null)));
    return out;
  })();
  /* the one deadline: whatever the steps above wait on (a draw-state probe, a compileAsync that never settles), the warm ends by deadlineMs (ok false; a short grace lets the ready loop's own,
     more detailed answer at deadlineMs come first); the pipeline watch is let go there too */
  const run = Promise.race([inner.then((r) => r, (e) => ({ ok: false, error: String(e?.message ?? e).slice(0, 200) })),
    new Promise((res) => later(() => { if (!over) { over = true; watch?.stop(); } res({ ok: false, error: 'deadline', ms: Math.round(now() - t0) }); }, deadlineMs + 500))]).then((r) => { over = true; if (F) F.done = true; return r; });   /* done before any caller resumes: a retry after it starts afresh (its stand-ins reused) */
  if (F) { F.run = run; INFLIGHT.set(material, F); run.then(() => { if (INFLIGHT.get(material) === F) INFLIGHT.delete(material); }); }
  if (gate?.track) gate.track(name, run);
  /* after the swap: the first real draws of the land with this material, each checked against what the warm made (the same key = the same pipeline object from three's cache) */
  run.then((res) => {
    if (!res?.pipelines) return; let n = 0, same = 0, ready = 0, other = 0; const seen = new Set(), tEnd = now() + 20000, rts = WARMED_RTS.get(res) ?? null;
    const w = watchPipelines(renderer, (ro, pl) => { if (!pl || ro?.material !== material || ro.object?.userData?.warmProxy || !(ro.object === ground || ro.object?.userData?.landOne || ro.object?.userData?.landTile) || seen.has(pl)) { if (now() > tEnd) w.stop(); return; }
      if (rts && !rts.has(ro.context?.renderTarget ?? null)) { if (!seen.has(pl)) { seen.add(pl); other++; res.drawnOtherStates = other; } return; }   /* fix-devlost-2: a draw in a state the warm was not asked for (a probe or cube capture, a cache) is not a miss of this warm */
      seen.add(pl); n++; if (warmed.has(pl)) same++; if (backend.get(pl)?.pipeline !== undefined) ready++;
      const info = { drawnPipelines: n, sameKey: same === n, readyAtDraw: ready === n }; res.drawn = info; gate?.note?.(name, info); if (!info.sameKey) gate?.miss?.(name, info); if (n >= 4 || now() > tEnd) w.stop(); });   /* land-1: a drawn pipeline the warm did not make: the record says not warm */
    setTimeout(() => w.stop(), 20000);
  }, () => {});
  return run;
}
/*
 * fix4-stage1: A WARM THAT MISSED NEVER PUTS ITS MATERIAL ON THE LAND. The caller swapped the land ground in after a miss or a timeout and freed the old one in
 * the same continuation, so the 277 KB cold compile moved onto the live draw. Now the ground keeps the material it wears (the moss ground, drawn and compiled during the load) until a warm says ok;
 * a miss is warmed again (three's cache finds the same pipelines, so a retry waits on the same compile, never a second one) until holdMs or maxTries, then ends in an explicit 'held' state the caller
 * shows as a chip. A failed compile ends at once (it does not heal). The newer ground set meanwhile (still() false) wins: 'replaced'.
 * holdLandGround({ attempt(i) -> Promise<{ ok, failed?, error? }>, still() -> bool, holdMs, maxTries, restMs }) -> { state: 'warm' | 'held' | 'replaced', w, tries, why? }
 */
export const LAND_HOLD_MS = 120000, LAND_HOLD_TRIES = 3;
export async function holdLandGround({ attempt, still = () => true, holdMs = LAND_HOLD_MS, maxTries = LAND_HOLD_TRIES, restMs = 1000, now: clock = now, nap = sleep } = {}) {
  const t0 = clock(); let w = null, tries = 0;
  for (;;) {
    try { w = await attempt(tries); } catch (e) { w = { ok: false, error: String(e?.message ?? e).slice(0, 200) }; }
    tries++;
    if (!still()) return { state: 'replaced', w, tries };
    if (w && w.ok === true) return { state: 'warm', w, tries };
    const compileFailed = (w?.failed ?? 0) > 0 || /failed to compile/.test(String(w?.error ?? ''));
    if (compileFailed || tries >= maxTries || clock() - t0 + restMs >= holdMs) return { state: 'held', w, tries, why: compileFailed ? 'its shader failed to compile' : 'its shader was not ready in ' + Math.round((clock() - t0) / 1000) + ' s (' + String(w?.error ?? 'not warm').slice(0, 80) + ')' };
    await nap(restMs);
    if (!still()) return { state: 'replaced', w, tries };
  }
}
/** the replaced ground material leaves after the new one has drawn: two frames, then the device's submitted work (trace-life.js retireAfter; the gpu-admit ledger when the page has one) */
export function retireMaterial(renderer, mat) { if (!mat) return; retireAfter(() => mat.dispose?.(), { frames: 2, device: renderer?.backend?.device ?? null }); }
const sayGround = (text, o = {}) => { try { const S = globalThis.__say; if (!S) return; if (text) S.set?.('land-ground', text, { ms: 0, ...o }); else S.clear?.('land-ground'); } catch (e) { /* no status stack */ } };
/** the chip of a held land ground: what stays and why (the status stack's 'land-ground' row) */
export function sayGroundHeld(why, say = sayGround) { say('Land surface held back', { sub: (why || 'its shader was not ready') + ' · the simpler ground stays' }); }
export async function prepareLandMaterial({ THREE, TSL, renderer, scene, camera, material, envSize = 128, attributes = null }) {
  const stats = { envMs: 0, compileMs: 0, warmMs: 0 };
  let cube = null, cubeCam = null; const envScene = new THREE.Scene(), sky = scene.getObjectByName?.('sky');
  if (sky?.material) { const dome = new THREE.Mesh(sky.geometry, sky.material); dome.frustumCulled = false; envScene.add(dome); }
  else envScene.backgroundNode = TSL.mix(TSL.vec3(0.32, 0.36, 0.42), TSL.vec3(0.06, 0.12, 0.28), TSL.smoothstep(0, 0.6, TSL.positionWorldDirection.y));
  const refreshSky = () => {
    try {
      const t0 = now(); cube ??= new THREE.CubeRenderTarget(envSize, { type: THREE.HalfFloatType, generateMipmaps: false });
      cubeCam ??= new THREE.CubeCamera(1, Math.max(2000, camera?.far ?? 2000), cube);
      cubeCam.position.set(0, 0, 0); cubeCam.update(renderer, envScene); cube.texture.needsPMREMUpdate = true;
      if (material.envMap !== cube.texture) { material.envMap = cube.texture; material.needsUpdate = true; }
      stats.envMs = now() - t0; return true;
    } catch (e) { console.warn('land material: sky cube', e?.message ?? e); return false; }
  };
  refreshSky();
  const proxy = new THREE.Group(), tiny = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material); tiny.receiveShadow = true; for (const [k, a] of Object.entries(attributes ?? {})) tiny.geometry.setAttribute(k, a); tiny.frustumCulled = false; tiny.scale.setScalar(0.02); proxy.add(tiny);
  let t = now(); try { const RS = await realDrawStates({ THREE, renderer, scene, camera, tries: 1 }), st = RS.states, one = st.find((s) => s.from === 'scene-pass') ?? st[0]; stats.warmFrom = RS.from; const r = await warmAsync(renderer, proxy, { scene, camera, states: one ? [one] : [], deadlineMs: 30000 });   /* fix-stage2: the scene pass's state first */ stats.warmTargets = r.targets; stats.warmRenders = r.renders; if (r.error) console.warn('land material: compileAsync', r.error); } catch (e) { console.warn('land material: compileAsync', e?.message ?? e); }
  stats.compileMs = now() - t; t = now();
  try {
    const d = new THREE.Vector3(); camera.getWorldDirection(d); tiny.position.copy(camera.position).addScaledVector(d, 3); scene.add(tiny);
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
  } catch (e) { console.warn('land material: warm draw', e?.message ?? e); }
  scene.remove(tiny); stats.warmMs = now() - t;
  return { refreshSky, stats, dispose() { cube?.dispose(); } };
}
