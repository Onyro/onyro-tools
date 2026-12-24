// library-play-section.js: THE STAGE OF A PLAYGROUND SECTION. What every section has, whatever stands on it: the renderer and the shared studio (library-play-shell.js stageEnv); a hero framing per thing with an arrival glide; a slow turn when left alone; the camera menu's modes (fly-camera.js); the veil a switch happens under (no pops, no empty frames); the full view for recording (H, or Full view in the view strip; H or Esc brings the panels back); the frame loop; a picture of the view. sectionStage({ id, label, radius, far, onReady }) -> null (no WebGPU) | { root, canvas, renderer, scene, camera, env, sun, warmCtx, controls, fly, stats, veil(on), get veilOn, hero(box, opts), woke(), idle(ms), clean(on), get isClean, size(), snapshot(w, h), loop(frame), title({ name, id }), strip(tab) } while a thing is made the veil says so (busy); one that could not be made says so with Try again (failed), never an empty stage without a word said: { state: 'waiting' | 'making' | 'shown' | 'drawn' | 'short' | 'failed', name, why, tris, want } and the same state on document.documentElement.dataset.stage: a page run waits for html[data-stage=drawn]: three frames in a row whose triangles hold the thing's own (performance mark 'stage:drawn') sectionDesk(stage,...) what stands on it: picks, rebuilds, one build at a time madeSub, warmSub an Add maker's item as its subject, compiled before it is shown id: the root element's id and the page class (lpbld -> body.lplay-bld); label: what the canvas says; loop(frame): frame(t, dt) each frame, false holds the last picture hero(box, { big, least, glide, shadow }): box { min, max } metres; least: the smallest radius framed; shadow: the smallest half-width of the sun's shadow
import * as THREE from 'three/webgpu';
import { OrbitControls } from '/sdk/src/cam-control.js';
import { heroPose } from '/sdk/src/recipes/section-catalog.js';
import { createFlyCamera } from '/sdk/src/recipes/fly-camera.js';
import { mountShell, stageEnv } from './library-play-shell.js'; import { viewStrip } from './library-play-bar.js'; import { trisOf } from './library-play-panel.js';

const CSS = `.lpanel label:not(.own) span { color: var(--ink, #ece8df); }
body.lplay-section .pg .pg-fps, body.lplay-section .pg .pg-tris, body.lplay-section .pg .pg-build { display: none !important; }
.bld-veil { position: fixed; inset: 0; z-index: 4; pointer-events: none; background: radial-gradient(120% 90% at 50% 45%, #1b1d21 0%, #0d0e11 70%); opacity: 1; transition: opacity .55s cubic-bezier(.3,.6,.2,1); }
.bld-veil.fast { transition-duration: .26s; } .bld-veil.off { opacity: 0; }
body.bld-clean > :not(.lproot):not(.bld-veil):not(.bld-hint) { opacity: 0 !important; pointer-events: none !important; transition: opacity .35s ease !important; }
body.bld-unclean > :not(.lproot):not(.bld-veil):not(.bld-hint) { transition: opacity .35s ease !important; }
.bld-hint { position: fixed; inset: auto 0 28px; width: fit-content; margin: 0 auto; z-index: 9; padding: 6px 14px; border-radius: 999px; background: rgba(13,14,17,.7); color: rgba(236,232,223,.8); font: 400 12px var(--sans, Inter, system-ui, sans-serif); opacity: 0; transition: opacity .5s ease; pointer-events: none; }
.bld-hint.on { opacity: 1; }
.bld-say { position: fixed; inset: 34% 0 auto; width: fit-content; margin: 0 auto; z-index: 5; color: rgba(236,232,223,.72); font: 400 13px/1.4 var(--sans, Inter, system-ui, sans-serif); opacity: 0; transition: opacity .3s ease; pointer-events: none; }
.bld-say.on { opacity: 1; } .bld-say.bad { padding: 7px 14px; border-radius: 999px; background: rgba(13,14,17,.78); color: var(--ink, #ece8df); } .bld-say.bad.on { pointer-events: auto; }
.bld-say button { all: unset; cursor: pointer; margin-left: 10px; color: var(--teal, #8ee0cf); text-decoration: underline; text-underline-offset: 3px; } .bld-say button:focus-visible { outline: 1.5px solid var(--teal, #8ee0cf); outline-offset: 2px; }`;
const IDLE_MS = 6000, ORBIT_RPM = 0.45;
export const frames = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });

export async function sectionStage({ id, label, radius = 600, far = 2000, busy = 'Building', failed = 'This could not be built.' }) {
  mountShell(CSS); document.body.classList.add('lplay-section', id.replace(/^lp/, 'lplay-'));
  const root = Object.assign(document.createElement('div'), { id, className: 'lproot' }), canvas = document.createElement('canvas'); canvas.tabIndex = 0; canvas.setAttribute('aria-label', `${label}, live: drag to turn round it, V to change the camera, H for the full view`); root.append(canvas); document.body.append(root);
  const veilEl = Object.assign(document.createElement('div'), { className: 'bld-veil' }), hint = Object.assign(document.createElement('div'), { className: 'bld-hint', textContent: 'Press H to bring the panels back' }); document.body.append(veilEl, hint);
  const sayEl = Object.assign(document.createElement('div'), { className: 'bld-say' }); sayEl.setAttribute('role', 'status'); document.body.append(sayEl); let sayT = 0;
  const said = { state: 'waiting', name: null, why: null, tris: 0, want: 0 }, setSaid = (state, o = {}) => { Object.assign(said, o, { state }); document.documentElement.dataset.stage = state; try { performance.mark('stage:' + state); } catch { /* no marks here */ } };
  /** say('making', { name }) after a short wait, say('shown', { name, group }), say('failed', { name, why, again }): the one word of what the stage is doing */
  function say(state, { name = said.name, why = null, group = null, again = null } = {}) {
    clearTimeout(sayT); setSaid(state, { name, why, tris: 0, want: group ? trisOf(group) ?? 0 : 0 }); sayEl.classList.remove('on', 'bad'); watch.group = group; watch.n = 0; watch.t = performance.now();
    if (state === 'making') sayT = setTimeout(() => { sayEl.textContent = busy; sayEl.classList.add('on'); }, 350);
    if (state === 'failed') { sayEl.textContent = failed; if (again) sayEl.append(Object.assign(document.createElement('button'), { type: 'button', textContent: 'Try again', onclick: again })); sayEl.classList.add('on', 'bad'); if (stageHas()) sayT = setTimeout(() => sayEl.classList.remove('on'), 6000); }
  }
  const watch = { group: null, n: 0, t: 0, bare: 0 }; let stageHas = () => false;
  /** after each frame: does the picture hold the thing's triangles */
  function watched() {
    const tris = renderer.info?.render?.triangles ?? 0; if (!watch.group) { if (!stageHas()) watch.bare = tris; return; } if (said.state !== 'shown' && said.state !== 'short') return;
    said.tris = tris; watch.n = tris - watch.bare >= Math.max(1, said.want * 0.25) ? watch.n + 1 : 0;
    if (watch.n >= 3) setSaid('drawn'); else if (said.state === 'shown' && performance.now() - watch.t > 8000) { setSaid('short', { why: `${tris} triangles in the frame, ${said.want} in the thing` }); console.warn(`[${id}] not all drawn`, said.why); }
  }
  if (!navigator.gpu) { veilEl.remove(); root.textContent = 'The playground needs WebGPU: open it in a recent Chrome or Edge.'; return null; }
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; await renderer.init();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.2, 6000);
  const env = stageEnv({ THREE, scene, renderer, radius }), sun = env.sun;   /* the shared studio: sky, soft ground that fades out, key, fill, rim */

  // ---- the camera: a hero framing, an arrival glide, a slow turn when left alone (CamControls: damped, its own autoRotate)
  const controls = new OrbitControls(camera, canvas, { pivot: true }); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.48;
  let lastInput = performance.now(), gliding = false, last0 = null; const RATE = controls.rate ?? 12;
  const woke = () => { lastInput = performance.now(); controls.autoRotate = false; controls.autoRotateSpeed = 0; if (gliding) { gliding = false; controls.rate = RATE; } };
  controls.addEventListener('start', woke); for (const ev of ['pointerdown', 'wheel']) canvas.addEventListener(ev, woke, { passive: true });
  /* the window's free part: right of the panel, under the bar, left of the column, above the open gallery (the full view: all of it). The picture's middle moves there, so a tree stands whole in sight, foot and all */
  function freeRect() {
    const W = innerWidth, H = innerHeight, box = (q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && r.width > 1 && r.height > 1 ? r : null; }; if (clean) return { x: 0, y: 0, w: W, h: H }; if (W < 721) { const v = box('#lpview'); return { x: 0, y: 104, w: W, h: Math.max(160, (v?.top ?? H * 0.56) - 116) }; }
    const l = box('.pg, .lpanel'), t = box('#lpbar') ?? { bottom: 158 }, r = box('.lpcol') ?? { left: W - 338 } /* the bar and the column are made after the first plant: their places */, v = box('.bgal[data-open="true"]') ?? box('#lpview'), x0 = l && l.right < W * 0.45 ? l.right : 0, x1 = r && r.left > W * 0.55 ? r.left : W, y0 = t && t.bottom < H * 0.35 ? t.bottom : 0, y1 = v && v.top > H * 0.4 ? v.top : H; return { x: x0, y: y0, w: Math.max(200, x1 - x0), h: Math.max(160, y1 - y0) };
  }
  const mid = { x: 0, y: 0, tx: 0, ty: 0, n: 0, set: false };
  function centre(dt) { if (mid.n++ % 12 === 0) { const F = freeRect(); mid.tx = F.x + F.w / 2 - innerWidth / 2; mid.ty = F.y + F.h / 2 - innerHeight / 2; } const k = mid.set ? 1 - Math.exp(-dt * 7) : 1, dx = mid.tx - mid.x, dy = mid.ty - mid.y; if (mid.set && Math.abs(dx) + Math.abs(dy) < 0.3) return; mid.set = true; mid.x += dx * k; mid.y += dy * k; camera.setViewOffset(innerWidth, innerHeight, -mid.x, -mid.y, innerWidth, innerHeight); }
  function hero(box, { big = false, least = 1, glide = false, shadow = 40, tight = false } = {}) {
    controls.update(0);   /* the control reads the camera once before its limits and its pose are set; unread, the next setView or frame read the camera's old place (the ground at 0, 0, 0) over the new pose, and the first thing opened was never seen */
    last0 = [box, { big, least, shadow, tight }]; const F = freeRect(), P = heroPose(box, { aspect: F.w / F.h, fov: (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * (F.h / innerHeight)) * 360) / Math.PI, big, least });   /* fitted to the part of the window no panel covers */
    if (tight) { const [w, h, d] = [0, 1, 2].map((i) => box.max[i] - box.min[i]), th = Math.tan((camera.fov * Math.PI) / 360), D = Math.max(least, w * 0.36, d * 0.36) + Math.max((h * 0.5 * innerHeight) / F.h, (Math.max(w, d) * 0.56 * innerHeight) / F.w) * 1.14 / th; P.target[1] = box.min[1] + h * 0.5; P.position = [P.target[0] + Math.sin(P.yaw) * Math.cos(0.12) * D, P.target[1] + Math.sin(0.12) * D, P.target[2] + Math.cos(P.yaw) * Math.cos(0.12) * D]; P.distance = D; }   /* a tree is looked at from a person's side, near level, its own height filling the picture; a ball round it left it small */
    controls.minDistance = Math.max(2 * Math.min(1, least), P.distance * 0.12); controls.maxDistance = P.distance * 6; camera.near = Math.min(0.2, P.distance * 0.02); camera.far = Math.max(far, P.distance * 12); camera.updateProjectionMatrix();
    if (glide) { const out = P.position.map((v, i) => P.target[i] + (v - P.target[i]) * 1.22); out[1] += P.distance * 0.04; controls.setView(out, P.target, false); controls.rate = 1.6; gliding = true; controls.setView(P.position, P.target, true); setTimeout(() => { if (gliding) { gliding = false; controls.rate = RATE; } }, 2600); }
    else controls.setView(P.position, P.target, true);
    const s = Math.max(shadow, P.distance * 0.9); Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: Math.max(600, P.distance * 4) }); sun.shadow.normalBias = (3 * s) / sun.shadow.mapSize.x; sun.shadow.camera.updateProjectionMatrix();
    lastInput = performance.now() - IDLE_MS * 0.4;   /* the slow turn starts a little after it arrives */
  }
  const fly = createFlyCamera({ THREE, camera, dom: canvas, controls, fit: () => { if (last0) hero(...last0); }, mode: 'orbit', speed: 8 });

  // ---- the veil: every switch happens under it; the first build is under it too
  let clean = false, veilOn = true; const veil = (on, fast = on) => new Promise((res) => { veilEl.classList.toggle('fast', fast); requestAnimationFrame(() => { veilEl.classList.toggle('off', !on); veilOn = on; setTimeout(res, on ? 280 : 560); }); });
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.clearViewOffset(); mid.set = false; mid.n = 0; camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();

  // ---- the full view for recording: H or the strip's Full view tucks every panel away; H or Esc brings them back
  let hintT = 0;
  function setClean(on = !clean) { const was = clean; clean = !!on; if (was && !clean) { document.body.classList.add('bld-unclean'); setTimeout(() => document.body.classList.remove('bld-unclean'), 450); } document.body.classList.toggle('bld-clean', clean); clearTimeout(hintT); hint.classList.toggle('on', clean); if (clean) hintT = setTimeout(() => hint.classList.remove('on'), 1600); if (clean) canvas.focus({ preventScroll: true }); }
  const typing = (t) => !!t?.closest?.('input, select, textarea, [contenteditable="true"]');
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && clean) { e.preventDefault(); e.stopImmediatePropagation(); setClean(false); return; }   /* first Esc leaves the full view; the next goes back as before */
    if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e.target)) { e.preventDefault(); setClean(); }
    else if (!typing(e.target) && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) woke();
  }, true);
  const onBar = (f, sel) => { let n = 0; const t = () => { const el = document.querySelector(sel); if (el) f(el); else if (++n < 60) requestAnimationFrame(t); }; requestAnimationFrame(t); };   /* the bar is made after the stage returns */
  /* they sit in the view strip, the top bar stays the same on every stage */
  const strip = (tab) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'lpgridbtn lpown bld-full', textContent: 'Full view' }); b.title = 'Tuck every panel away to record (H; H or Esc brings them back)'; b.setAttribute('aria-keyshortcuts', 'H'); b.onclick = () => setClean(true); viewStrip().append(...(tab ? [tab] : []), b); };
  /** the bar's title: the thing on the stage, its Library page behind it */
  const title = ({ name, id: lid }) => onBar((t) => { t.textContent = name; t.title = name + (lid ? ' (opens its page in the Library)' : ''); if (lid) t.href = '/library.html?id=' + encodeURIComponent(lid); }, '#lpbar .ttl');

  // ---- the loop: frame() returning false holds the last picture (a thing being built again); the slow turn eases in after a rest
  const stats = { fps: 0 };
  function loop(frame) {
    let frames0 = 0, t0 = performance.now(), last = performance.now();
    renderer.setAnimationLoop(() => {
      const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
      const idle = t - lastInput > IDLE_MS && fly.mode === 'orbit' && !gliding; if (idle) { controls.autoRotate = true; controls.autoRotateSpeed = Math.min(ORBIT_RPM, (controls.autoRotateSpeed || 0) + ORBIT_RPM * dt / 3); }
      if (fly.mode === 'orbit') controls.update(dt); else fly.update(dt); centre(dt);
      try { if (frame(t / 1000, dt) === false) return; } catch (e) { if (!stats.updateErr) { stats.updateErr = String(e?.message ?? e).slice(0, 200); console.warn('[' + id + '] update', e); } } renderer.render(scene, camera); watched();
      frames0++; if (t - t0 > 1000) { stats.fps = Math.round((frames0 * 1000) / (t - t0)); frames0 = 0; t0 = t; }
    });
  }
  /** the view as a picture, drawn and read in the same task (a WebGPU canvas read after an await is blank) */
  const snapshot = (w = 288, h = 216) => { try { camera.clearViewOffset(); mid.set = false; mid.n = 0; renderer.render(scene, camera); const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), W0 = canvas.width, H0 = canvas.height, s = Math.min(W0 / w, H0 / h); c.getContext('2d').drawImage(canvas, (W0 - w * s) / 2, (H0 - h * s) / 2, w * s, h * s, 0, 0, w, h); return c.toDataURL('image/webp', 0.9); } catch (e) { console.warn('a save without its picture:', e?.message ?? e); return ''; } };
  return { root, canvas, renderer, scene, camera, env, sun, warmCtx: { THREE, renderer, scene, camera }, controls, fly, stats, veil, get veilOn() { return veilOn; }, hero, woke, say, said, has: (f) => { stageHas = f; }, get stripEl() { return viewStrip(); }, clean: setClean, get isClean() { return clean; }, size, snapshot, loop, title, strip };
}

/** WHAT STANDS ON THE STAGE, and how it changes (moved out of library-play-buildings.js with the stage): one build at a time (two towns could build at once and hold both in memory); a pick happens under the veil and lights its card, the newest
 *  pick wins, a knob nudged while another thing is coming never overtakes it; a knob's rebuild is swapped in one frame, the view kept unless the thing grew.
 *    sectionDesk(stage, { make(S) -> sub, next(entry, { K, full }) -> S, draw(S), hero({ glide }), light(id), shown(S, { first }), tag }) -> { S, cur, holding, pick(entry, { first, K, full }), rebuild(), later(redraw, ms), hush() }
 *      S: { entry, lib, ... } what is chosen; sub: { group, box: { min, max }, attach(), update(t, dt), dispose() }; make a sub hidden until attach(); holding: a made item is building again, the frame loop holds its last picture (S.hold) */
export function sectionDesk(stage, { make, next, draw, hero, light = () => {}, shown = () => {}, rebuilt = () => {}, tag = 'stage' }) {
  const D = { S: null, cur: null, holding: false }; let token = 0, timer = 0, picking = 0, pickTok = 0, chain = Promise.resolve();
  stage.has(() => !!D.cur); const queued = (S, my) => { const p = chain.then(() => (my === token ? make(S) : null)); chain = p.then(() => {}, () => {}); return p; }, own = () => light(D.S?.entry?.id ?? D.S?.lib ?? null), lift = (my) => { if (pickTok === my) { own(); if (stage.veilOn) stage.veil(false); } };
  D.later = (redraw, ms) => { clearTimeout(timer); timer = setTimeout(() => { if (picking) return; if (redraw) draw(D.S); D.rebuild(); }, ms); };
  D.hush = () => clearTimeout(timer);   /* a knob still waiting to build is dropped (undo writes the whole set) */
  D.rebuild = async () => {
    const my = ++token, S = D.S; if (S.hold) D.holding = true;
    try { const n = await queued(S, my); if (!n) return; if (my !== token) { n.dispose(); return; }
      const was = D.cur, ext = (b, i) => b.max[i] - b.min[i]; D.cur = n; n.attach(); stage.say('shown', { group: n.group }); was?.dispose(); rebuilt(S);
      if (!was || [0, 1].some((i) => Math.abs(ext(n.box, i) - ext(was.box, i)) > 0.25 * ext(was.box, i))) hero({ glide: false });
    } catch (e) { console.warn(`[${tag}] build`, e); if (my === token) stage.say('failed', { why: String(e?.message ?? e), again: () => D.rebuild() }); } finally { if (my === token) D.holding = false; }
  };
  async function body(e, my, first, K, full) {
    stage.say('making', { name: e?.name ?? null }); if (!first) await stage.veil(true); if (my !== token) { lift(my); return; }
    const S = await next(e, { K, full }); let sub = null, why = null; try { sub = await queued(S, my); } catch (err) { why = String(err?.message ?? err); console.warn(`[${tag}] build`, err); }
    if (my !== token) { sub?.dispose(); lift(my); return; }
    if (!sub) { if (!D.S) { D.S = S; draw(S); } else { own(); draw(D.S); } stage.say('failed', { why, again: () => D.pick(e, { first, K, full }) }); await stage.veil(false); return; }   /* it could not be made: the stage stays as it was (the first time, its panel still opens) */
    D.cur?.dispose(); D.S = S; D.cur = sub; sub.attach(); stage.say('shown', { group: sub.group }); draw(S); hero({ glide: true }); shown(S, { first }); await frames(3); if (my === token) await stage.veil(false);
  }
  D.pick = async (e, { first = false, K = null, full = null } = {}) => { clearTimeout(timer); const my = ++token; pickTok = my; picking = my; D.holding = false; light(e?.id ?? null); try { await body(e, my, first, K, full); } finally { if (picking === my) picking = 0; } };
  return D;
}
/** a made item (Add's makers: web/build-add-make.js) as a stage's sub: hidden until it is attached, its box from what was drawn or its preset's own size */
export async function madeSub(THREE, h, { r = 8, height = 8 } = {}) {
  if (!h?.group) throw new Error('nothing was made'); h.group.visible = false;   /* the maker hangs it in its root at once: hidden until it is warmed and swapped */
  const bx = new THREE.Box3().setFromObject(h.group, true), ok = Number.isFinite(bx.min.x) && bx.max.x > bx.min.x && bx.max.x - bx.min.x < r * 6 + 40, box = ok ? { min: bx.min.toArray(), max: bx.max.toArray() } : { min: [-r, 0, -r], max: [r, height, r] }; box.min[1] = Math.max(box.min[1], -0.5);
  return { group: h.group, handle: h, update: (t, dt) => h.update?.(t, dt), dispose: () => h.dispose?.(), box, attach: () => { h.group.visible = true; } };
}
/** its pipelines compiled off the frame before it is shown (sdk/src/shading/layer-warm.js warmSubject, through the compile guard); its disposal lets the warm copies go -> ms */
export async function warmSub(stage, sub, tag) {
  const { warmSubject } = await import('/sdk/src/shading/layer-warm.js'), W = await warmSubject(stage.warmCtx, sub.group).catch((e) => { console.warn(`[${tag}] warm`, e?.message ?? e); return null; }); if (!W) return 0;
  const d0 = sub.dispose; sub.dispose = () => { W.release(); d0(); }; return W.ms;
}
