// fly-camera.js: FLY AND WALK FOR EVERY PLAYGROUND. One controller beside an OrbitControls: orbit (the host's own controls), fly (W moves where you look), walk (W moves level, the height stays until Q / E). Mouse drag looks round, the wheel travels toward the cursor (in fly and walk), W A S D or the arrows move (in walk, W / S and up / down step: sdk/src/recipes/walk-step.js), Q and E go down and up, Shift is four times faster (a run in walk). V cycles orbit, fly, walk; F fits the item (the host's fit). Keys typed in a field are left alone. const fly = createFlyCamera({ THREE, camera, dom, controls, fit, onMode, speed, mode }) controls: an OrbitControls (or null: fly and walk only); fit(): the host frames the item fly.update(dt) each frame (call controls.update() only when fly.mode === 'orbit') fly.set('orbit' | 'fly' | 'walk') fly.mode fly.speed fly.fit() fly.onChange(fn) fly.press(key, down) fly.dispose() flyControl(fly) -> the camera control on screen: Orbit · Fly · Walk and Fit, for any playground's bar
import { wheelAmount } from '../cam-control.js'; import { createWalkStep } from './walk-step.js';   // Walk's W / S and up / down arrows are eased steps, held keys chain, Shift runs
export const FLY_MODES = ['orbit', 'fly', 'walk'];
export const WALK_TIP = 'W/S or arrows step, hold Shift to run';
const RM = () => { try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export function createFlyCamera({ THREE, camera, dom, controls = null, fit = null, onMode = null, speed = 3, mode = null } = {}) {
  const keys = new Set(), e = new THREE.Euler(0, 0, 0, 'YXZ'), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const WS = createWalkStep(), S = { mode: mode ?? (controls ? 'orbit' : 'walk'), speed, drag: null }, subs = new Set(), tell = () => { onMode?.(S.mode); for (const f of subs) f(S.mode, S.speed); };
  const typing = (t) => !!t?.closest?.('input, select, textarea, [contenteditable="true"]');
  function set(m) {
    if (!FLY_MODES.includes(m) || (m === 'orbit' && !controls)) return S.mode;
    const was = S.mode; S.mode = m;
    if (controls) controls.enabled = m === 'orbit';
    if (m === 'orbit' && was !== 'orbit' && controls) { camera.getWorldDirection(fwd); const d = Math.max(1, camera.position.distanceTo(controls.target)); controls.target.copy(camera.position).addScaledVector(fwd, d); controls.update(); }
    if (m !== 'orbit') { e.setFromQuaternion(camera.quaternion, 'YXZ'); e.z = 0; }
    dom.style.cursor = m === 'orbit' ? '' : 'grab'; tell(); return m;
  }
  const doFit = () => { fit?.(); if (S.mode !== 'orbit') e.setFromQuaternion(camera.quaternion, 'YXZ'); };
  const onKey = (ev, down) => {
    if (typing(ev.target)) return; const k = ev.key.toLowerCase();
    if (down && !ev.repeat && k === 'v') { const order = controls ? FLY_MODES : FLY_MODES.slice(1); set(order[(order.indexOf(S.mode) + 1) % order.length]); return; }
    if (down && !ev.repeat && k === 'f' && fit) { doFit(); return; }
    if (down && !ev.repeat && S.mode === 'walk' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { const d = k === 'w' || k === 'arrowup' ? 1 : k === 's' || k === 'arrowdown' ? -1 : 0; if (d) WS.press(d); }
    if (down) keys.add(k); else keys.delete(k);
  };
  const kd = (ev) => onKey(ev, true), ku = (ev) => onKey(ev, false), blur = () => keys.clear();
  const pd = (ev) => { if (S.mode === 'orbit') return; S.drag = { x: ev.clientX, y: ev.clientY, yaw: e.y, pitch: e.x }; dom.setPointerCapture?.(ev.pointerId); dom.style.cursor = 'grabbing'; };
  const pm = (ev) => { if (!S.drag || S.mode === 'orbit') return; e.y = S.drag.yaw - (ev.clientX - S.drag.x) * 0.004; e.x = Math.max(-1.5, Math.min(1.5, S.drag.pitch - (ev.clientY - S.drag.y) * 0.004)); camera.quaternion.setFromEuler(e); };
  const pu = () => { S.drag = null; if (S.mode !== 'orbit') dom.style.cursor = 'grab'; };
  const wh = (ev) => { if (S.mode === 'orbit') return; ev.preventDefault(); const r = dom.getBoundingClientRect(), V = camera.position.constructor, n = wheelAmount(ev), a = new V(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1), 0.5).unproject(camera).sub(camera.position).normalize(); if (S.mode === 'walk') { a.y = 0; a.normalize(); } camera.position.addScaledVector(a, -n * 0.01 * S.speed); }   // the wheel travels toward the cursor (cam-control.js); the speed keys stay W A S D
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
  dom.addEventListener('pointerdown', pd); dom.addEventListener('pointermove', pm); dom.addEventListener('pointerup', pu); dom.addEventListener('wheel', wh, { passive: false });
  function update(dt) {
    if (S.mode === 'orbit') { WS.reset(); return; }
    const sp = S.speed * (keys.has('shift') ? 4 : 1) * Math.min(dt, 0.1); camera.getWorldDirection(fwd);
    if (S.mode === 'walk') { fwd.y = 0; if (fwd.lengthSq() < 1e-8) fwd.set(-Math.sin(e.y), 0, -Math.cos(e.y)); fwd.normalize(); }
    right.crossVectors(fwd, up).normalize();
    const has = (...k) => k.some((q) => keys.has(q)), P = camera.position;
    if (S.mode === 'walk') { const d = WS.update(Math.min(dt, 0.1), { fwd: has('w', 'arrowup'), back: has('s', 'arrowdown'), run: keys.has('shift'), scale: S.speed / 2, instant: RM() }); if (d) P.addScaledVector(fwd, d); } else WS.reset();   /* the step's walking pace is 2 m/s: the playground's speed scales it */
    if (S.mode === 'fly') { if (has('w', 'arrowup')) P.addScaledVector(fwd, sp); if (has('s', 'arrowdown')) P.addScaledVector(fwd, -sp); }
    if (has('d', 'arrowright')) P.addScaledVector(right, sp); if (has('a', 'arrowleft')) P.addScaledVector(right, -sp);
    if (has('e')) P.y += sp; if (has('q')) P.y -= sp;
    camera.updateMatrixWorld();
  }
  if (S.mode !== 'orbit') set(S.mode); else if (controls) controls.enabled = true;
  const api = {
    get mode() { return S.mode; }, get speed() { return S.speed; }, set speed(v) { S.speed = v; tell(); }, set, update, canOrbit: !!controls, fit: doFit, camera, get stepping() { return WS.moving; },
    /** listen to mode and speed changes: fn(mode, speed); returns the unsubscribe */
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
    /** look from p toward q (any mode but orbit keeps the look for its own update) */
    look(p, q) { camera.position.copy(p); camera.lookAt(q); e.setFromQuaternion(camera.quaternion, 'YXZ'); e.z = 0; if (controls && S.mode === 'orbit') { controls.target.copy(q); controls.update(); } },
    press(k, down = true) { if (down) keys.add(k); else keys.delete(k); },
    dispose() { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); dom.removeEventListener('pointerdown', pd); dom.removeEventListener('pointermove', pm); dom.removeEventListener('pointerup', pu); dom.removeEventListener('wheel', wh); const L = globalThis.__flyCams; if (L) L.splice(L.indexOf(api) >>> 0, 1); },
  };
  (globalThis.__flyCams ??= []).push(api);   /* the page's cameras, for its checks */
  return api;
}

export const FLY_CONTROL_CSS = `.flyctl .fit { margin-left: 4px; }`;   /* Orbit, Fly, Walk are the kit's tab row (.ui-tabs.is-sm, web/app/tokens.css); only the gap before Fit is its own */
const TIPS = { orbit: 'Orbit round the item (V cycles the modes)', fly: 'Fly where you look: W A S D, Q E, drag to look, the wheel travels toward the cursor (V)', walk: 'Walk: ' + WALK_TIP + '; A D sideways, Q E up and down, drag to look, the wheel travels toward the cursor (V)' };
const label = (m) => m[0].toUpperCase() + m.slice(1);
/** the camera control: Orbit · Fly · Walk (each a button with aria-pressed; Orbit disabled where there is nothing to circle) and Fit */
export function flyControl(fly, { doc = document } = {}) {
  if (!doc.getElementById('flyctl-css')) doc.head.append(Object.assign(doc.createElement('style'), { id: 'flyctl-css', textContent: FLY_CONTROL_CSS }));
  const el = doc.createElement('span'); el.className = 'flyctl ui-tabs is-sm'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Camera');
  el.innerHTML = FLY_MODES.map((m) => `<button type="button" data-m="${m}" title="${TIPS[m]}"${m === 'orbit' && !fly.canOrbit ? ' disabled' : ''}>${label(m)}</button>`).join('') + '<button type="button" class="fit" title="Fit the item in view (F)">Fit</button>';
  const paint = (mode = fly.mode, sp = fly.speed) => { for (const b of el.querySelectorAll('button[data-m]')) { const on = b.dataset.m === mode; b.setAttribute('aria-pressed', String(on)); b.textContent = label(b.dataset.m) + (on && mode !== 'orbit' ? ' · ' + (+sp).toFixed(1) + ' m/s' : ''); } };
  el.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b || b.disabled) return; if (b.classList.contains('fit')) fly.fit(); else fly.set(b.dataset.m); });
  fly.onChange(paint); paint(); return el;
}
