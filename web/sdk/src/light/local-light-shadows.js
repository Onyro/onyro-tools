// local-light-shadows.js: real shadows from the one or two local lights that matter most to the view. The clustered light set (many-lights.js) shades every lamp without shadows; The shadow draw itself is the existing path: speed/shadow-cache.js adopts a casting spot light and redraws its map only when the light or a caster moved. const LS = createLampShadows({ THREE, scene, registry: localLights(), max: 2, size: 512 }) LS.tick(camera) once a frame (cheap: it picks every 12th frame) LS.setEnabled(b) LS.stats pickShadowLamps({ lamps, eye, dir, prev, max, maxDist, margin }) -> ids pure, Node-tested: the choice with hysteresis ROOM BOX: a shadowed lamp is still clipped to its room box like the clustered lights (local-lights.js), so a wall that does not cast can never let it light the next room. boxFactor(rec, p) 0..1 the CPU test (Node-tested, the same smoothstep box as evalCPU and the shader); makeBoxedSpot({ THREE, TSL }) -> a SpotLight class whose light node multiplies its colour by that box (the lamp's box rides in light.userData.box, set by fit()); createLampShadows takes it as `Spot` and falls back to THREE.SpotLight (no clip) when it is not given. The three SpotLight is created once, on the first lamp, and stays in the scene (intensity 0 when unused): adding or removing a light would recompile every material.
import { intensityOf, rangeOf } from './local-lights.js';
import { lightLedger } from '../speed/light-admit.js';

const LUMW = [0.2126, 0.7152, 0.0722];
/** how much a lamp matters to the view: its light, falling with distance squared, a quarter if it is behind the camera */
/*
 * a lamp with an aim (its pool: a spot's axis down to the floor) is scored where its light
 * lands: the pool's distance, full in the frame (about 37 deg off the axis), 0.3 at its edge, 0.1 beside it, 0.03 behind; a lamp without one as before
 */
export function lampScore(l, eye, dir) {
  const p = l.aim ?? l.pos, dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1e-6;
  const front = dir ? (dx * dir[0] + dy * dir[1] + dz * dir[2]) / d : 1;
  if (l.aim) return l.lum / (1 + d2) * (front > 0.8 ? 1 : front > 0.5 ? 0.3 : front > -0.2 ? 0.1 : 0.03);
  return l.lum / (1 + d2) * (front > -0.2 ? 1 : 0.25);
}
/** lamps: [{ id, pos, lum }]. Keeps the previous choice until a challenger is `margin` times better than the weakest keeper, so it never flickers between two near-equal lamps */
export function pickShadowLamps({ lamps, eye, dir = null, prev = [], max = 2, maxDist = 14, margin = 1.6 }) {
  const sc = new Map();
  for (const l of lamps) { const d = Math.hypot(l.pos[0] - eye[0], l.pos[1] - eye[1], l.pos[2] - eye[2]); if (d <= maxDist && l.lum > 0) sc.set(l.id, lampScore(l, eye, dir)); }
  const keep = prev.filter((id) => sc.has(id)).slice(0, max);   /* keepers hold their slot, so a lamp never moves between the two shadow lights */
  const rest = [...sc.keys()].filter((id) => !keep.includes(id)).sort((x, y) => sc.get(y) - sc.get(x));
  for (const id of rest) {
    if (keep.length < max) { keep.push(id); continue; }
    let w = 0; for (let i = 1; i < keep.length; i++) if (sc.get(keep[i]) < sc.get(keep[w])) w = i;
    if (sc.get(id) > margin * sc.get(keep[w])) keep[w] = id; else break;
  }
  return keep;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the room-box factor of a lamp record (local-lights.js record(): 18 on, 20..22 centre, 23 sin yaw, 24..26 half, 27 cos yaw) at world point p; 1 when the lamp has no box */
export function boxFactor(rec, p) {
  if (!(rec[18] > 0.5)) return 1;
  const wx = p[0] - rec[20], wy = p[1] - rec[21], wz = p[2] - rec[22], sy = rec[23], cy = rec[27], lx = wx * cy - wz * sy, lz = wx * sy + wz * cy;
  return (1 - smooth(rec[24], rec[24] + 0.15, Math.abs(lx))) * (1 - smooth(rec[25], rec[25] + 0.15, Math.abs(wy))) * (1 - smooth(rec[26], rec[26] + 0.15, Math.abs(lz)));
}
/** a SpotLight subclass whose node (three's SpotLightNode) is clipped by the lamp's room box: the same box maths as many-lights.js, applied before the shadow term */
export function makeBoxedSpot({ THREE, TSL }) {
  const { uniform, float, abs, smoothstep, positionWorld, renderGroup } = TSL;
  class BoxedSpotLightNode extends THREE.SpotLightNode {
    static get type() { return 'BoxedSpotLightNode'; }
    constructor(light) { super(light); this.boxA = uniform(new THREE.Vector4(0, 0, 0, 0)).setGroup(renderGroup); this.boxB = uniform(new THREE.Vector4(1, 1, 1, 1)).setGroup(renderGroup); this.boxOn = uniform(0).setGroup(renderGroup); }
    customCacheKey() { return super.customCacheKey() + 6151; }
    update(frame) { super.update(frame); const b = this.light.userData.box; if (b) { this.boxA.value.set(b[0], b[1], b[2], b[3]); this.boxB.value.set(b[4], b[5], b[6], b[7]); this.boxOn.value = b[8]; } else this.boxOn.value = 0; }
    setupDirect(builder) {
      const o = super.setupDirect(builder); if (!o) return o;
      const A = this.boxA, B = this.boxB, c = positionWorld.sub(A.xyz), lx = c.x.mul(B.w).sub(c.z.mul(A.w)), lz = c.x.mul(A.w).add(c.z.mul(B.w));
      const inside = float(1).sub(smoothstep(B.x, B.x.add(0.15), abs(lx))).mul(float(1).sub(smoothstep(B.y, B.y.add(0.15), abs(c.y)))).mul(float(1).sub(smoothstep(B.z, B.z.add(0.15), abs(lz))));
      return { ...o, lightColor: o.lightColor.mul(this.boxOn.greaterThan(0.5).select(inside, float(1))) };
    }
  }
  class BoxedSpotLight extends THREE.SpotLight {}
  BoxedSpotLight.registerNode(BoxedSpotLightNode);
  return BoxedSpotLight;
}

export function createLampShadows({ THREE, scene, registry, max = 2, size = 512, every = 12, maxDist = 14, Spot = null }) {
  const stats = { picks: 0, changes: 0, poseUpdates: 0, active: 0 };
  let on = true, slots = null, ids = [], frame = 0, regVer = -1, prepared = false;
  const sig = new Map();
  /* a lamp's map redraw asks the frame's shadow caps (light-admit.js, a lamp's share); one held back stays wanted and is asked again at the next tick */
  const pend = new Set();
  const ask = (L) => { if (lightLedger().shadow({ px: L.shadow.mapSize.x * L.shadow.mapSize.y, lamp: true })) { L.shadow.needsUpdate = true; pend.delete(L); return true; } pend.add(L); stats.held = (stats.held ?? 0) + 1; return false; };
  function build() {
    slots = [];
    for (let i = 0; i < max; i++) {
      const L = new (Spot || THREE.SpotLight)(0xffffff, 0, 0, Math.PI / 4, 0.3, 2);
      L.castShadow = true; L.shadow.mapSize.set(size, size); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.03; L.shadow.radius = 3;
      L.shadow.camera.near = 0.05; L.userData.localLampShadow = true; L.name = 'lamp-shadow-' + i;
      /* no map drawn (the shadow cache leaves it alone, autoUpdate off), so a slot made at load costs no shadow pass (wake() below) */
      L.shadow.autoUpdate = false; L.shadow.needsUpdate = false; L.userData.shadowCacheOff = true; L.userData.lampShadowIdle = true;
      scene.add(L, L.target); slots.push(L);
    }
  }
  /* the first lamp a slot gets: its map drawn from then on, through the shadow cache (speed/shadow-cache.js adopts a casting spot whose autoUpdate is on and redraws it only on change) */
  function wake(L) { if (!L.userData.lampShadowIdle) return; delete L.userData.lampShadowIdle; delete L.userData.shadowCacheOff; L.shadow.autoUpdate = true; L.shadow.needsUpdate = true; }
  function fit(L, it) {
    const d = it.def, I = intensityOf(d), r = rangeOf(d, I), s = [d.position, d.direction, I, d.outer, d.inner, r, d.kind, d.box ? [d.box.centre, d.box.half, d.box.yaw] : 0].flat(3).join();
    if (sig.get(L) === s) return;
    sig.set(L, s);
    L.position.fromArray(d.position); L.target.position.set(d.position[0] + d.direction[0], d.position[1] + d.direction[1], d.position[2] + d.direction[2]); L.target.updateMatrixWorld(); L.updateMatrixWorld();
    const wide = d.kind === 'point' ? 150 : d.outer;
    L.angle = Math.min(Math.PI / 2 - 0.02, wide * Math.PI / 360); L.penumbra = d.kind === 'point' ? 0 : Math.max(0, Math.min(1, 1 - d.inner / d.outer));
    L.color.setRGB(I[0], I[1], I[2]); L.intensity = 1; L.distance = r; L.decay = 2; L.shadow.camera.far = r; L.shadow.camera.fov = wide; L.shadow.camera.updateProjectionMatrix();
    const q = it.rec; L.userData.box = q[18] > 0.5 ? [q[20], q[21], q[22], q[23], q[24], q[25], q[26], q[27], 1] : null;
    ask(L); stats.poseUpdates++;
  }
  function release(L) { pend.delete(L); sig.delete(L); L.intensity = 0; L.userData.box = null; }
  /*
 * THE LAMP PASS BUILT DURING THE LOAD. r9-diag (View 9) proved what the switch-on builds: the lamp shadow pass's own render objects for every caster it
 * sees, whose material keys differ from the sun cascades' (the same caster: cascade key 4394105988680756,
 * lamp key 2462415575763015), so not one of the sun's pipelines is reused; they were built in the first frame the lamps drew (the switch-on, or the first move when a held still drew
 * nothing: The first slot of a prepared pair draws its map ONCE while the page loads, idle (intensity 0, nothing lit), wide open over every lamp of the scene (a
 * downward cone of 172 degrees from above the lamps, far enough to hold every room), so every caster kind's lamp-pass pipeline is made among the load's own; both slots share them (the
 * key is the same for slot 0 and slot 1). Again whenever the casters or the lamps change (checked every 90 frames, a scene walk that only counts), until Lamp shadows first come on
 */
  let warmSig = '', warmed = 0, restoreAt = -1, everOn = false, offFrame = 0, forceWarm = false, warmWaitAt = 0; const WARM_MAX = 16;
  /*
 * furniture that came in after the last 90-frame look met a lamp pass that had never drawn it.
 * warmSigNow() is that look; warmReady() says whether the last warm draw was of the scene as it is now, and asks for one at the next frame when it was not. The switch-on waits for it
 */
  const warmSigNow = () => { let casters = 0; if (typeof scene.traverse === 'function') scene.traverse((o) => { if (o.castShadow && (o.isMesh || o.isPoints || o.isLine)) casters++; }); else casters = scene.children?.size ?? 0; return registry.version + ':' + casters; };
  function prewarm() {
    offFrame++;
    if (restoreAt >= 0 && offFrame >= restoreAt && !slots[0].shadow.needsUpdate) { const L = slots[0]; sig.delete(L); L.angle = Math.PI / 4; L.distance = 0; L.shadow.camera.far = 500; restoreAt = -1; }
    const forced = forceWarm; forceWarm = false; if (everOn || warmed >= WARM_MAX || (!forced && offFrame % 90 !== 1)) return;
    const ps = []; for (const it of registry.items.values()) { const d = it.def; if (d.lumens > 0 && (d.kind === 'spot' || d.kind === 'point')) ps.push(d.position); }
    if (!ps.length) return;
    const s = warmSigNow(); if (s === warmSig) return; warmSig = s;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of ps) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    const c = lo.map((v, k) => (v + hi[k]) / 2), ext = Math.max(4, Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / 2 + 6), up = 2, far = ext * 2 + hi[1] - lo[1] + 12, L = slots[0];
    L.position.set(c[0], hi[1] + up, c[2]); L.target.position.set(c[0], hi[1] + up - 1, c[2]); L.target.updateMatrixWorld(); L.updateMatrixWorld();
    L.angle = 1.5; L.distance = far; L.shadow.camera.far = far; L.shadow.camera.fov = 172; L.shadow.camera.updateProjectionMatrix(); L.intensity = 0;
    sig.delete(L); L.shadow.needsUpdate = true; restoreAt = offFrame + 2; warmed++; stats.prewarms = warmed;
  }
  function candidates() {
    const out = [];
    for (const it of registry.items.values()) {
      const d = it.def; if (d.level <= 0 || d.lumens <= 0 || (d.kind !== 'spot' && d.kind !== 'point')) continue;
      const I = intensityOf(d), r = Math.min(2.6, rangeOf(d, I)), aim = d.kind === 'spot' && d.direction ? d.position.map((v, k) => v + d.direction[k] * r) : null;
      out.push({ id: it.id, pos: d.position, aim, lum: I[0] * LUMW[0] + I[1] * LUMW[1] + I[2] * LUMW[2] });
    }
    return out;
  }
  function apply(newIds) {
    if (newIds.length && !slots) build();
    for (const id of ids) if (!newIds.includes(id)) registry.setMuted?.(id, false);
    ids = newIds; stats.active = ids.length; if (!slots) return;
    slots.forEach((L, i) => { const it = ids[i] != null ? registry.items.get(ids[i]) : null; if (it) { registry.setMuted?.(it.id, true); wake(L); fit(L, it); } else release(L); });
  }
  return {
    stats, get ids() { return ids.slice(); }, get enabled() { return on; },
    /** the two spot lights exist (made on the first lamp picked); refresh(): every shadow map drawn again at the next tick (after a warm-up that skipped casters, warmLampShadows) */
    get built() { return !!slots; },
    /* the two spots made now, idle (intensity 0, no map), so every material compiles with them from the first frame and the switch-on changes no light key */
    prepare() { if (!slots) build(); prepared = true; return slots.length; },
    /** true when the switch-on may come: not prepared (nothing to warm), already on, the warm draws used up, no lamps yet, or the last warm draw was of the casters and lamps as they are now and its map is drawn */
    warmReady() { if (!prepared || !slots || everOn || warmed >= WARM_MAX) return true; let lit = false; for (const it of registry.items.values()) { const d = it.def; if (d.lumens > 0 && (d.kind === 'spot' || d.kind === 'point')) { lit = true; break; } } if (!lit) return true;
      const ok = warmSigNow() === warmSig && restoreAt < 0 && !slots[0].shadow.needsUpdate, now = performance.now(); if (ok) { warmWaitAt = 0; return true; }
      warmWaitAt ||= now; if (now - warmWaitAt > 8000) return true;   /* never held back for long: a page that draws nothing meanwhile switches on as before */
      forceWarm = true; const st = globalThis.__still; if (st && st.state !== 'live') st.reset?.(); globalThis.__speed?.onDemand?.wake?.(300); return false; },   /* a held still draws nothing, so the warm draw needs a frame */ refresh() { if (slots) for (const L of slots) { sig.delete(L); ask(L); } regVer = -1; },
    setEnabled(b) { b = !!b; if (b === on) return; on = b; if (!on) apply([]); else { everOn = true; regVer = -1; frame = 0; } },
    /** once a frame; it picks every `every`th frame (or at once when the lights changed) and refits only a lamp that moved or changed; off and prepared: the load's warm draw (prewarm) */
    tick(camera) {
      if (pend.size) for (const L of [...pend]) ask(L);
      if (!on) { if (slots && prepared) prewarm(); return; } frame++;
      if (registry.version === regVer && frame % every) return;
      const eye = new THREE.Vector3(), dv = new THREE.Vector3(); camera.getWorldPosition(eye); camera.getWorldDirection(dv);
      const next = registry.enabled ? pickShadowLamps({ lamps: candidates(), eye: eye.toArray(), dir: dv.toArray(), prev: ids, max, maxDist }) : [];
      stats.picks++; regVer = registry.version;
      if (next.length !== ids.length || next.some((id, i) => id !== ids[i])) { stats.changes++; apply(next); } else ids.forEach((id, i) => { const it = registry.items.get(id); if (it) fit(slots[i], it); });
    },
    dispose() { pend.clear(); apply([]); if (slots) for (const L of slots) { L.removeFromParent(); L.target.removeFromParent(); L.dispose?.(); } slots = null; sig.clear(); },
  };
}

/*
 * The two casting spots change every lit material's lights, so three
 * rebuilt about 60 pipelines in one frame (test-villa View 9: a 750 ms frame and 37 of 39 frames over 50 ms in the 6 s after). warmLampShadows spreads that out of sight:
 * - the last frame is laid over the canvas as a still picture (a 2D copy in its own element over the canvas);
 * - nostall.js's async mode is on (renderer[Symbol.for('lens.nostall')].async): each new shader is written within the frame budget and its pipeline made in the background, the page
 * drawing what is ready under the still;
 * - it ends when the spots exist and no pipeline has been pending and no draw skipped for 4 frames (or capMs): the shadow maps drawn again (casters skipped during the warm-up), the still
 * faded out over 160 ms, async back as it was only once nothing is pending. A camera move fades the still at once and the build goes on in the background (never the rest in one frame).
 * No nostall on the page: on at once, as before.
 * the still is taken INSIDE the draw. A WebGPU canvas holds its picture only in the task that drew it (copied from a frame callback it read blank every
 * after a draw to the canvas (no render target: the post chain's last quad, or a plain render) a microtask copies it, still in
 * the same task, before the browser shows it. The page is held drawing meanwhile (speed on-demand), so a settled page that draws nothing still gives that frame.
 * r7-b found the second blank: a HELD still (lens/still.js, the settled photograph) returns from renderer.render without drawing, so the canvas keeps the last picture it showed and a copy
 * in that task is blank too. Then the picture is the still's own, and a blank copy never ends the wait: the next real draw is tried.
 * grabCanvasFrame(renderer, { ms }) -> Promise<HTMLCanvasElement | null>   null: no draw reached the canvas within ms, or every copy read blank
 * warmLampShadows({ renderer, camera, LS, enable, capMs }) -> Promise<{ ms, readyMs, frames, cover, ended, grabMs, from }>
 */
const litEnough = (doc, c) => { try {
  const t = doc.createElement('canvas'); t.width = 16; t.height = 16; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 16, 16);
  const d = x.getImageData(0, 0, 16, 16).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] + d[i + 1] + d[i + 2] > 6) lit++;
  return lit >= 24;
} catch { return false; } };
async function heldStill(renderer, doc) {
  const st = renderer?.[Symbol.for('lens.still')]; if (!st || !st.enabled || st.state === 'live' || typeof st.capture !== 'function' || typeof ImageData === 'undefined') return null;
  try { const img = await st.capture(); if (!img?.width) return null; const c = doc.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0); c.dataset.from = 'still'; return litEnough(doc, c) ? c : null; } catch { return null; }
}
export function grabCanvasFrame(renderer, { ms = 1500 } = {}) {
  const cv = renderer?.domElement, doc = typeof document !== 'undefined' ? document : null;
  if (!cv || !doc || typeof renderer.render !== 'function') return Promise.resolve(null);
  const od = globalThis.__speed?.onDemand, tok = Symbol('lamp-shadow-grab');
  return heldStill(renderer, doc).then((held) => held || new Promise((res) => {
    let done = false, queued = false; const orig = renderer.render;
    const copy = () => { try { const c = doc.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); c.dataset.from = 'draw'; return litEnough(doc, c) ? c : null; } catch { return null; } };
    function hook(...a) {
      const r = orig.apply(this, a);
      if (!done && !queued && (renderer.getRenderTarget?.() ?? null) === null) { queued = true; queueMicrotask(() => { const c = copy(); if (c) fin(c); else queued = false; }); }
      return r;
    }
    const fin = (c) => { if (done) return; done = true; if (renderer.render === hook) renderer.render = orig; try { od?.release?.(tok); } catch { /* none */ } res(c); };
    renderer.render = hook; try { od?.hold?.(tok, ms + 500); } catch { /* none */ }
    setTimeout(() => fin(null), ms);
  }));
}
export async function warmLampShadows({ renderer, camera, LS, enable, capMs = 30000 }) {
  const ns = renderer?.[Symbol.for('lens.nostall')], cv = renderer?.domElement, doc = typeof document !== 'undefined' ? document : null;
  if (!ns || !ns.on || !cv || !doc || typeof requestAnimationFrame !== 'function') { enable(); return { ms: 0, frames: 0, cover: false, ended: 'no nostall' }; }
  const t0 = performance.now(), nf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const cover0 = await grabCanvasFrame(renderer, { ms: 2500 }); let cover = cover0; const from = cover0?.dataset?.from ?? null;
  const grabMs = Math.round(performance.now() - t0);
  if (!cover) { enable(); return { ms: grabMs, frames: 0, cover: false, ended: 'no still', grabMs, from }; }
  { const r = cv.getBoundingClientRect(); Object.assign(cover.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', pointerEvents: 'none', zIndex: '1', transition: 'opacity 160ms ease-out' }); cover.dataset.lampShadowWarm = '1'; cv.after(cover); }
  const od = globalThis.__speed?.onDemand, tok = Symbol('lamp-shadow-warm'); try { od?.hold?.(tok, Math.max(capMs * 3, 90000) + 4000); } catch { /* none */ }
  const was = ns.async, cam0 = camera ? camera.matrixWorld.elements.slice() : null, moved = () => !!cam0 && camera.matrixWorld.elements.some((v, i) => Math.abs(v - cam0[i]) > 1e-5);
  const fade = () => { if (!cover) return; const c = cover; cover = null; c.style.opacity = '0'; setTimeout(() => c.remove(), 220); };
  /* the warm-up's own timeline (window.__lampWarmLog [ms, what]): its steps, every 30th frame's counts and every frame over 100 ms, so a long frame can be placed */
  const LOG = (globalThis.__lampWarmLog = []), mark = (s) => { if (LOG.length < 400) LOG.push([Math.round(performance.now()), s]); };
  const counts = () => { const s = ns.stats; return `pending ${ns.pending} own ${s.asyncOwn ?? 0} built ${s.built} paged ${s.paged ?? 0} skipped ${s.skipped} deferred ${s.deferred}`; };
  let tf = performance.now(); const step = async () => { await nf(); const t = performance.now(), dt = t - tf; tf = t; if (dt > 100) mark(`long ${Math.round(dt)} ms, ${counts()}`); };
  mark(`grabbed (${from}) in ${grabMs} ms`);
  ns.async = true; enable(); mark('enabled, ' + counts());
  let frames = 0, quiet = 0, last = '', ended = 'cap', readyMs = null;
  /*
 * capMs ends the still, never the background build: a 4.8 s
 * frame, 106 pipelines, the last 26 s after the switch); the build goes on to quiet or hardMs
 */
  const hardMs = Math.max(capMs * 3, 90000);   /* the same as the on-demand hold above */
  try {
    while (performance.now() - t0 < hardMs) {
      await step(); frames++; if (frames % 30 === 0) mark(`frame ${frames}, ${counts()}`);
      if (cover && moved()) { ended = 'camera'; fade(); mark('camera moved'); }
      if (cover && performance.now() - t0 > capMs) { ended = 'cap'; fade(); mark('cap: still faded'); }
      const k = String(ns.stats.skipped) + ':' + ns.stats.deferred;
      quiet = LS?.built && !ns.pending && k === last ? quiet + 1 : 0; last = k;
      if (quiet >= 4) { if (cover) ended = 'ready'; break; }
    }
    readyMs = Math.round(performance.now() - t0); mark('ready, ' + counts());
    try { LS?.refresh?.(); } catch { /* none */ }
    /* the maps redrawn and everything they bring built with async still on: async ends only after 30 frames in which nothing new was built, skipped, deferred or pending (the shadow
       cache draws a map on its own later frame; ended two frames after the refresh, a map drawn after async was off could build its casters' pipelines in one frame) */
    const all = () => { const s = ns.stats; return [ns.pending, s.asyncOwn ?? 0, s.built, s.paged ?? 0, s.skipped, s.deferred].join(':'); };
    let calm = 0, key = all(); await step(); await step(); fade(); mark('still faded, ' + counts());
    for (let i = 0; i < 600 && calm < 30; i++) { await step(); const k2 = all(); calm = !ns.pending && k2 === key ? calm + 1 : 0; key = k2; }
    mark(`calm (${calm}), ${counts()}`);
  } finally {
    ns.async = was; fade(); try { od?.release?.(tok); } catch { /* none */ } mark('async back');
  }
  for (let i = 0; i < 60; i++) await step(); mark('60 frames after, ' + counts());
  return { ms: Math.round(performance.now() - t0), readyMs, frames, cover: true, ended, grabMs, from };
}
