// carpet-warm.js: make a carpet (or any group) ready to draw WITHOUT a frame gap. three builds a pipeline the first time it draws an object: three r186's compileAsync writes the WGSL in slices (it yields between objects) and asks for every pipeline with createRenderPipelineAsync; compileComputeAsync does the same for compute kernels. Nothing waits for them: the page keeps drawing. The catch: A pipeline made for the canvas is made again on the first real frame. So the warm first WATCHES one real frame: the state the page renders its scene with (target, MRT, call depth, context node, lighting, camera layers), and compiles under exactly that state, so the first real draw finds its render object, its WGSL and its pipeline ready. Transparent objects are left out of compileAsync (the r170 trap in CLAUDE.md: it throws and leaves the renderer blank); they compile on their first frame. const w = await warmAsync(renderer, carpet.group, { scene, camera, kernels: carpet.kernels(), onProgress: (done, total) =>..., deadlineMs }); // w: { ms, renders, kernels, targets, error?, timedOut? } ('deadline' past deadlineMs, default 30 s) const states = await drawStates(renderer, scene, camera); // the page's own render states for that scene (one frame watched); warmAsync calls it when `states` is not given The group need not be in the scene (lights come from `scene`), but it must be visible while warmAsync starts; draw nothing of it until the promise resolves. MEASURED: on this PC's Chrome the async compiles still hold up the GPU process's frames (4 to 14 s gaps while they run) and take far longer in total (41 s against 5 to 11 s), and the compileAsync render objects were often made again at the first real draw (its loop runs after the page's state is put back). warmAsync stays for hosts and later Chromes (?bloomwarm=async). Everywhere else it TRICKLES (warmTrickle): one pipeline a frame with a rest between, so the presets warm in the background and a pick never freezes the page.
const nextFrame = () => new Promise((r) => { let d = false; const go = () => { if (!d) { d = true; r(); } }; if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); setTimeout(go, 100); });

const WATCH = Symbol.for('recipes.warm.watch');
/** the render states the page draws `scene` with through `camera`: watched over up to `frames` frames of the page's own loop. [{ rt, mrt, depth, ctx, lighting, mask }]; [] when nothing drew it */
export async function drawStates(renderer, scene, camera, frames = 4) {
  if (!renderer?.render) return [];
  let w = renderer[WATCH];
  if (!w) {                                                                      // one wrapper for the renderer's life: a cheap pass-through when nobody watches (others may wrap render after us)
    const orig = renderer.render; w = renderer[WATCH] = { list: null };
    renderer.render = function (sc, cam) {
      const L = w.list; if (L && sc === L.scene && cam === L.camera) { const st = { rt: this.getRenderTarget(), mrt: this.getMRT(), depth: (this._callDepth ?? -1) + 1, ctx: this.contextNode, lighting: this.lighting, mask: cam.layers.mask }; if (!L.out.some((x) => x.rt === st.rt && x.mrt === st.mrt && x.depth === st.depth && x.ctx === st.ctx)) L.out.push(st); }
      return orig.call(this, sc, cam);
    };
  }
  const L = { scene, camera, out: [] }; w.list = L;
  try { for (let i = 0; i < frames && !L.out.length; i++) await nextFrame(); if (L.out.length) await nextFrame(); } finally { if (w.list === L) w.list = null; }
  return L.out;
}

// compileComputeAsync hands three's pipeline utils an array for the pipeline's promise (createComputePipelineAsync); a wrapper installed over them that drops the third argument turns every one of them into a synchronous compile, which froze the page for seconds. While a warm runs, a call that brings that array goes straight to three's own method.
const ASYNC = Symbol.for('recipes.warm.asyncCompute');
function asyncCompute(renderer) {
  const pu = renderer.backend?.pipelineUtils, own = pu && Object.getPrototypeOf(pu)?.createComputePipeline; if (typeof own !== 'function') return () => {};
  let a = pu[ASYNC]; if (!a) { a = pu[ASYNC] = { n: 0, prev: null, fn: null }; }
  if (a.n++ === 0) { a.prev = pu.createComputePipeline; a.fn = function (pipeline, bindings, promises) { return Array.isArray(promises) ? own.call(this, pipeline, bindings, promises) : a.prev.call(this, pipeline, bindings, promises); }; pu.createComputePipeline = a.fn; }
  return () => { if (--a.n === 0) { if (pu.createComputePipeline === a.fn) pu.createComputePipeline = a.prev; else a.fn = null; } };
}

/*
 * THE WARM THAT IS USED: draw the group in the page's own frames, so every pipeline is made for exactly the state it will be drawn in, then wait for the GPU.
 * The compiles are synchronous: a host calls this where a stall is expected anyway. A carpet with nothing grown draws nothing visible.
 * update(): the carpet's own per-frame step (its culls dispatch, so their kernels compile too). Resolves { ms } when the GPU has caught up.
 */
export async function warmByDrawing(renderer, group, o = {}) {
  gateRelease(group);
  let drawn = false; const t0 = performance.now(), frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  const added = !group.parent && o.scene; if (added) o.scene.add(group); const vis = group.visible; group.visible = true;
  try {
    for (let i = 0; i < (o.frames ?? 2); i++) { o.update?.(); await frame(); }
    drawn = await cardAnswered(renderer?.backend?.device, o.ms ?? 30000);
  } finally { group.visible = vis; if (added) group.removeFromParent(); }
  return { ms: Math.round(performance.now() - t0), drawn, ...(drawn ? {} : { error: NO_ANSWER }) };   /* no answer from the card is not drawn */
}

/*
 * THE TRICKLE: warmByDrawing's warm, spread out. The group joins the scene with every draw hidden; then one compute
 * kernel a frame (compiled off the frame), then one draw shown a frame, each followed by a rest, so no frame ever waits for more than one pipeline and the page stays usable while it runs. update()
 * (the carpet's step: its culls, compiled first) runs before every shown draw; last, the GPU is waited for. o.wait(): awaited before every step (a background warm pauses while the pen moves or a foreground warm runs);
 * o.rest ms between steps (default 40); o.onProgress(done, total). Resolves { ms, steps, worst (the longest step, ms), drawn: true }.
 */
export async function warmTrickle(renderer, group, o = {}) {
  gateRelease(group);
  const t0 = performance.now(), rest = o.rest ?? 40, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))), nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const added = !group.parent && o.scene; if (added) o.scene.add(group); const vis = group.visible; group.visible = true;
  const draws = []; group.traverse((x) => { if (x !== group && (x.isMesh || x.isPoints || x.isLine || x.isSprite)) draws.push(x); }); const was = draws.map((x) => x.visible);
  const ks = (o.kernels ?? []).filter((k) => k?.isComputeNode), total = ks.length + draws.length; let worst = 0, steps = 0, drawn = false, made = 0;
  // what is measured is the page's worst FRAME during a step (an async compile may take long without holding a frame)
  let gap = 0, lastF = performance.now(), on = true; const tick = (n) => { const d = n - lastF; lastF = n; if (d > gap) gap = d; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const top = [], timed = async (fn, what) => { if (o.wait) await o.wait(); gap = 0; lastF = performance.now(); await fn(); const d = gap; if (d > worst) worst = d; steps++; top.push([Math.round(d), what]); o.onProgress?.(steps, total); if (rest) await nap(rest); };
  try {
    draws.forEach((x) => { x.visible = false; });
    // each cull kernel on its own: compiled off the frame (o.kernelMode 'async', the default), or dispatched alone ('sync': renderer.compute, the pipeline update() uses; a pass alone only counts into its own draw arguments, and every draw is hidden)
    for (const [n, k] of ks.entries()) { if (renderer._isDeviceLost) break; await timed(async () => { if (o.kernelMode === 'sync') renderer.compute(k); else made += await warmKernels(renderer, [k]); await frame(); }, 'kernel ' + n); }
    // the culls run before any draw is shown and again before each one: a cull pass that has never run leaves its draw at EVERY instance of the pool (cull.js sweep), and a shelf carpet's whole
    // capacity drawn frame after frame hung the card (DXGI_ERROR_DEVICE_HUNG, the first run of this warm)
    await timed(async () => { o.update?.(); await frame(); }, 'first update');
    for (let i = 0; i < draws.length; i++) { if (!was[i] || renderer._isDeviceLost) continue; await timed(async () => { o.update?.(); draws[i].visible = true; await frame(); }, 'draw ' + (draws[i].name || draws[i].type) + ' ' + i); }
    await timed(async () => { o.update?.(); await frame(); }, 'last update');
    drawn = await cardAnswered(renderer?.backend?.device, o.ms ?? 30000);
  } finally { on = false; draws.forEach((x, i) => { x.visible = was[i]; }); group.visible = vis; if (added) group.removeFromParent(); }
  return { ms: Math.round(performance.now() - t0), steps, worst: Math.round(worst), slowest: top.sort((a, b) => b[0] - a[0]).slice(0, 4).map((x) => x[0] + ' ' + x[1]).join(', '), drawn, ...(o.kernelMode === 'sync' ? {} : { kernels: made }), ...(drawn ? {} : { error: NO_ANSWER }) };
}

/** compute kernels only (a system's kernels that run later, at a first touch or a first burst), off the frame; resolves the number that has a pipeline */
/*
 * fix4-stage1: NO COMPILE HERE IS AWAITED WITHOUT AN END. A compileAsync or compileComputeAsync that never settles ends at its deadline (bounded(): 'deadline', never a
 * yes); the async-compute wrapper stays until the real promise settles (pipelines asked after the deadline still go async, never the nostall synchronous path)
 */
import { budgetedCompile } from '../lens/slice-pace.js';
import { cardAnswered } from '../speed/gpu-backlog.js';
import { whenMade } from './pass-watch.js';
import { release as gateRelease } from './carpet-shader-gate.js';   /* a carpet warmed here leaves the shader gate first (no mesh compiled twice) */
export const WARM_DEADLINE_MS = 30000;
const NO_ANSWER = 'the card did not answer';
/* how many of these kernels really have a pipeline now; one still being made for another pass is waited for, up to what is left of the caller's deadline (a renderer that cannot tell: counted, as before) */
async function madeOf(renderer, ks, ms) { const v = await Promise.all(ks.map((k) => bounded(whenMade(renderer, k, { silentMs: ms }), ms))); return v.filter((x) => x.ok && (x.v === 'made' || x.v === 'unknown')).length; }
export function bounded(p, ms, later = (f, t) => setTimeout(f, t)) {
  let timer = null; const run = Promise.resolve(p).then((v) => ({ ok: true, v }), (e) => ({ ok: false, error: String(e?.message ?? e).slice(0, 200) }));
  return Promise.race([run, new Promise((res) => { timer = later(() => res({ ok: false, timedOut: true, error: 'deadline' }), ms); })]).finally(() => { try { clearTimeout(timer); } catch (e) { /* a test clock */ } });
}
export async function warmKernels(renderer, kernels = [], o = {}) {
  const ks = kernels.filter((k) => k?.isComputeNode); if (!ks.length || !renderer?.compileComputeAsync || renderer._isDeviceLost) return 0;
  const t0 = performance.now(), ms = o.deadlineMs ?? WARM_DEADLINE_MS, un = asyncCompute(renderer); let p; try { p = renderer.compileComputeAsync(ks); } catch (e) { un(); return 0; }
  Promise.resolve(p).then(un, un);   /* the wrapper goes when the compile itself ends, not at the deadline */
  const r = await bounded(p, ms, o.later); return r.ok ? madeOf(renderer, ks, Math.max(0, ms - (performance.now() - t0))) : 0;   /* a deadline or a rejection compiled nothing: 0, never the count; a compile that answered counts only the pipelines that are there */
}

const isTransparent = (o) => { const m = o.material; return Array.isArray(m) ? m.some((x) => x?.transparent) : !!m?.transparent; };

/** compile `group` for every state the page draws `scene` in, and `kernels` (compute nodes), with three's non-blocking compiles. Resolves { ms, renders, kernels, targets, transparent, error? }. */
export async function warmAsync(renderer, group, o = {}) {
  gateRelease(group);
  const t0 = performance.now(), out = { ms: 0, renders: 0, kernels: 0, targets: 0, transparent: 0 }, scene = o.scene, camera = o.camera, prog = o.onProgress, deadlineMs = o.deadlineMs ?? WARM_DEADLINE_MS, left = () => Math.max(0, deadlineMs - (performance.now() - t0) + qwait);
  if (!renderer?.compileAsync || !group || !scene || !camera) { out.error = 'no compileAsync'; return out; }
  let qwait = 0;   /* ms spent waiting for the compile lock, not counted against the deadline */
  const kernels = (o.kernels ?? []).filter((k) => k?.isComputeNode);
  const tr = []; group.traverse((x) => { if ((x.isMesh || x.isPoints || x.isLine) && isTransparent(x) && x.visible) { tr.push(x); x.visible = false; } }); out.transparent = tr.length;
  let states = o.states ?? await drawStates(renderer, scene, camera);
  if (!states.length) states = [{ rt: renderer.getRenderTarget(), mrt: renderer.getMRT(), depth: 0, ctx: renderer.contextNode, lighting: renderer.lighting, mask: camera.layers.mask }];
  out.targets = states.length;
  let done = 0; const total = () => kernels.length + out.renders;
  try {
    for (const st of states) {
      if (renderer._isDeviceLost) break;
      const rc = renderer._renderContexts, get0 = rc?.get;
      let p, n = 0, tQ = performance.now(), tStart = null, started; const startedP = new Promise((r) => { started = r; });
      /*
 * the call goes through slice-pace budgetedCompile (the one compile lock; r187 awaits prepareAsync before it reads the target, so a target set around a raw call is lost
 * under the lock): it holds target st.rt, mrt st.mrt and lighting st.lighting for its call; wrap sets and puts back the rest (contextNode, transparent = false, the layers mask, the render context's depth)
 * around the synchronous half of the compile, before the first await. The deadline does not count the wait for the lock (qwait: a warm queued behind another is not late); the lock's own 30 s bound frees a stuck holder
 */
      const wrap = () => {
        tStart = performance.now(); qwait += tStart - tQ; started();
        const was = { ctx: renderer.contextNode, transparent: renderer.transparent, mask: camera.layers.mask };   /* review MEDIUM: taken HERE, as the compile starts (after any wait for the lock), never from before the queue */
        try {
          if (st.ctx) renderer.contextNode = st.ctx; renderer.transparent = false; camera.layers.mask = st.mask;
          if (get0) rc.get = function (t, m, cd) { return get0.call(this, t, m, cd ?? st.depth); };   // compileAsync asks for call depth 0; the scene inside a post pass is drawn at depth 1
          return renderer.compileAsync(group, camera, scene, (e) => { n = e.total; prog?.(done + e.loaded, total() + e.total); });
        } finally { if (get0) rc.get = get0; renderer.contextNode = was.ctx; renderer.transparent = was.transparent; camera.layers.mask = was.mask; }
      };
      p = budgetedCompile(renderer, group, camera, scene, { target: st.rt ?? null, mrt: st.mrt ?? null, lighting: st.lighting ?? null, name: 'carpet warm', wrap });
      await Promise.race([startedP, Promise.resolve(p).then(() => {}, () => {})]);   /* the deadline starts with the compile, not with the queue */
      const b = await bounded(p, left(), o.later); if (!b.ok) { out.error = b.timedOut ? 'deadline' : b.error; if (b.timedOut) out.timedOut = true; break; }   /* fix4-stage1: one deadline for every state's compile */
      out.renders += n; done += n;
    }
    if (!out.error && kernels.length && renderer.compileComputeAsync && !renderer._isDeviceLost) { const un = asyncCompute(renderer); let kp; try { kp = renderer.compileComputeAsync(kernels, (e) => prog?.(done + e.loaded, total())); } catch (e) { un(); throw e; } Promise.resolve(kp).then(un, un);
      const b = await bounded(kp, left(), o.later); if (b.ok) { out.kernels = await madeOf(renderer, kernels, left()); if (out.kernels < kernels.length) out.error = (kernels.length - out.kernels) + ' of ' + kernels.length + ' kernels were not made'; } else { out.error = b.timedOut ? 'deadline' : b.error; if (b.timedOut) out.timedOut = true; } }
  } catch (e) { out.error = String(e?.message ?? e).slice(0, 200); }
  finally { for (const x of tr) x.visible = true; }
  out.ms = Math.round(performance.now() - t0); return out;
}
