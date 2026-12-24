// cam-control.js: the one camera control set for every orbit view. The set, the same everywhere: scroll and pinch dolly toward the point under the cursor (a mouse wheel, a Magic Mouse and a trackpad alike; scroll never orbits or tilts), past the pivot the pivot moves on (dolly-through, so you never stall near a place), speed scales with the distance to that point, damped; left or middle drag orbits round the point under the cursor; right drag or Shift + drag pans; double-click flies to a point; hold right + W A S D flies; Shift+F or Home frames the scene. Two-finger orbit exists only behind the switch camPrefs.twoFingers (off by default). The maths is plain numbers on a "rig" { x, y, z, d, yaw, pitch } (x y z the pivot, d the distance, yaw/pitch the heading; same constructor and properties as three's OrbitControls, so a page changes one import) share one behaviour. No three.js import: vectors are made from the camera's own constructor.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const CAM_VERSION = 1;
const TWO_KEY = 'lens.cam.twoFingers';
/** the switch: trackpad two-finger orbit, off by default (a Magic Mouse sends the same small deltas, which tilted the camera) */
export const camPrefs = {
  get twoFingers() { try { return localStorage.getItem(TWO_KEY) === '1'; } catch (e) { return false; } },
  set twoFingers(v) { try { localStorage.setItem(TWO_KEY, v ? '1' : '0'); } catch (e) { /* private window */ } },
  /* the switch: orbit round the fixed pivot ahead of the camera, the old way, instead of round the point under the cursor at the press; off by default */
  get fixedPivot() { try { return localStorage.getItem('lens.cam.fixedPivot') === '1'; } catch (e) { return false; } },
  set fixedPivot(v) { try { localStorage.setItem('lens.cam.fixedPivot', v ? '1' : '0'); } catch (e) { /* private window */ } },
  /* the switch: the close-up limit, ON by default; off, the zoom goes as close as it did before (the Camera panel's Close-up limit row) */
  get nearLock() { try { return localStorage.getItem('lens.cam.nearLock') !== '0'; } catch (e) { return true; } },
  set nearLock(v) { try { localStorage.setItem('lens.cam.nearLock', v ? '1' : '0'); } catch (e) { /* private window */ } } };
export const CONTROL_SET = ['Scroll or pinch: zoom toward the point under the cursor, on a mouse, Magic Mouse or trackpad', 'Left or middle drag: orbit round the point under the cursor', 'Right drag, or Shift + drag: pan',
  'Double-click: fly to a point', 'Hold right + W A S D: fly (Builder)', 'Shift+F or Home: frame the scene'];
export const CONTROL_TEXT = CONTROL_SET.join('. ') + '.';

const K_DOLLY = 0.0015, K_ORBIT = 0.0052;
/** a wheel event as one number: pixels (lines and pages scaled), a pinch (Ctrl) is small per event so it counts more */
export function wheelAmount(e) { const dy = e.deltaY || 0, n = e.deltaMode === 1 ? dy * 33 : e.deltaMode === 2 ? dy * 400 : dy; return clamp(e.ctrlKey ? n * 6 : n, -320, 320); }
/** the old trackpad guess, used only when camPrefs.twoFingers is on */
export function looksLikePad(e, st) { const now = performance.now(), ay = Math.abs(e.deltaY);
  if (e.deltaMode !== 0) st.pad = false; else if (Math.abs(e.deltaX) > 0.5 && !e.shiftKey) st.pad = true; else if (now - (st.at || 0) < 220) { /* the same gesture */ } else st.pad = ay > 0 && ay < 40;
  st.at = now; return !!st.pad; }

export const fwdOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const rightOf = (yaw) => [Math.cos(yaw), 0, -Math.sin(yaw)];
export const upOf = (yaw, pitch) => [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
export function camPos(r) { const f = fwdOf(r.yaw, r.pitch); return [r.x - f[0] * r.d, r.y - f[1] * r.d, r.z - f[2] * r.d]; }
export const unwrapAngle = (to, from) => { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return from + d; };
/** a rig from a camera position and the point it looks at */
export function rigFrom(pos, tgt) { const dx = tgt[0] - pos[0], dy = tgt[1] - pos[1], dz = tgt[2] - pos[2], d = Math.max(1e-4, Math.hypot(dx, dy, dz));
  return { x: tgt[0], y: tgt[1], z: tgt[2], d, yaw: Math.atan2(-dx, -dz), pitch: Math.asin(clamp(dy / d, -1, 1)) }; }
/** the ray under a screen point (ndc -1..1, y up): origin and direction */
export function rayAt(r, fovDeg, aspect, nx, ny) { const f = fwdOf(r.yaw, r.pitch), R = rightOf(r.yaw), U = upOf(r.yaw, r.pitch), th = Math.tan(fovDeg * Math.PI / 360), o = camPos(r);
  const d = [f[0] + R[0] * nx * th * aspect + U[0] * ny * th, f[1] + R[1] * nx * th * aspect + U[1] * ny * th, f[2] + R[2] * nx * th * aspect + U[2] * ny * th], l = Math.hypot(d[0], d[1], d[2]); return { o, d: [d[0] / l, d[1] / l, d[2] / l] }; }

/*
 * FINE ORBIT. The hand's travel since the press sets the gain: the first pixels of a drag turn the view 0.3 times as far, so one pixel is a nudge,
 * and by 14 px it is the full rate; Alt held is finer still (a fifth), on top. plain numbers. Radians of orbit per pixel = ORBIT_PER_PX * orbitGain().
 */
export const ORBIT_PER_PX = 0.0052;
export function orbitGain(travelPx, fine = false) { const t = clamp(travelPx / 14, 0, 1), s = t * t * (3 - 2 * t); return (0.3 + 0.7 * s) * (fine ? 0.2 : 1); }
/* degrees a drag of px pixels turns the view when travelPx pixels into the drag (the number the proof reports); */
export const orbitStepDeg = (px, travelPx = 0, fine = false) => px * ORBIT_PER_PX * orbitGain(travelPx, fine) * 180 / Math.PI;
/*
 * ORBIT ABOUT THE POINT UNDER THE CURSOR: T { x, y, z, d, yaw, pitch } is the pivot rig, Q [x, y, z] the point grabbed at the press, (nx, ny) the cursor in ndc (-1..1, y up).
 * The view turns about Q, then the pivot slides so Q stays exactly under the cursor; o { fov (deg), aspect, pMin, pMax, floorY(x, z) }. Returns T.
 */
export function orbitAbout(T, Q, nx, ny, dyaw, dpitch, o = {}) {
  const p0 = T.pitch; T.yaw += dyaw; T.pitch = clamp(T.pitch + dpitch, o.pMin ?? -1.5533, o.pMax ?? 1.3963); const dp = T.pitch - p0;
  let v = [T.x - Q[0], T.y - Q[1], T.z - Q[2]]; const cy = Math.cos(dyaw), sy = Math.sin(dyaw); v = [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy];
  if (dp) { const R = rightOf(T.yaw), cp = Math.cos(dp), sp = Math.sin(dp), dot = R[0] * v[0] + R[2] * v[2], cr = [R[1] * v[2] - R[2] * v[1], R[2] * v[0] - R[0] * v[2], R[0] * v[1] - R[1] * v[0]];
    v = [v[0] * cp + cr[0] * sp + R[0] * dot * (1 - cp), v[1] * cp + cr[1] * sp, v[2] * cp + cr[2] * sp + R[2] * dot * (1 - cp)]; }
  T.x = Q[0] + v[0]; T.y = Q[1] + v[1]; T.z = Q[2] + v[2];
  const f = fwdOf(T.yaw, T.pitch), r = rightOf(T.yaw), u = upOf(T.yaw, T.pitch), q = [Q[0] - (T.x - f[0] * T.d), Q[1] - (T.y - f[1] * T.d), Q[2] - (T.z - f[2] * T.d)], lam = q[0] * f[0] + q[1] * f[1] + q[2] * f[2];
  if (lam > 0.05) { const th = Math.tan((o.fov ?? 50) * Math.PI / 360), ex = q[0] * r[0] + q[1] * r[1] + q[2] * r[2] - nx * lam * th * (o.aspect ?? 1), ey = q[0] * u[0] + q[1] * u[1] + q[2] * u[2] - ny * lam * th;
    T.x += r[0] * ex + u[0] * ey; T.y += r[1] * ex + u[1] * ey; T.z += r[2] * ex + u[2] * ey; if (o.floorY) T.y = Math.max(T.y, o.floorY(T.x, T.z)); }
  return T; }
/** where a world point lands on screen (ndc, y up) for a rig seen with fov (deg) and aspect; null behind the eye */
export function project(r, P, fovDeg, aspect) { const f = fwdOf(r.yaw, r.pitch), R = rightOf(r.yaw), U = upOf(r.yaw, r.pitch), C = camPos(r), q = [P[0] - C[0], P[1] - C[1], P[2] - C[2]], z = q[0] * f[0] + q[1] * f[1] + q[2] * f[2]; if (z <= 1e-6) return null;
  const th = Math.tan(fovDeg * Math.PI / 360); return [(q[0] * R[0] + q[1] * R[1] + q[2] * R[2]) / (z * th * aspect), (q[0] * U[0] + q[1] * U[1] + q[2] * U[2]) / (z * th)]; }

/*
 * THE CLOSE-UP LIMIT. A painted surface is sharp while one of its texels covers at most NEAR_MAG screen pixels (the region planner's
 * own ratio, kind-refine.js maxMag); a view `extent` metres wide painted with `texels` texels across reaches that at zmin = extent x focalPx / (texels x maxMag). focalPx: the screen pixels a metre covers at 1 m.
 */
export const NEAR_MAG = 1.5, NEAR_SOFT = 0.2;
export const focalPx = (fovDeg, heightPx) => (fovDeg > 0 && heightPx > 0 ? heightPx / 2 / Math.tan(fovDeg * Math.PI / 360) : 0);
export function nearLimit({ extent, texels, focalPx: fp, maxMag = NEAR_MAG }) { return extent > 0 && texels > 0 && fp > 0 && maxMag > 0 ? (extent * fp) / (texels * maxMag) : 0; }
/** the distance to a surface after a move of `move` metres toward it from `dist`, with the limit zmin: the hand's distance is bent over the last `soft` share above zmin (eased, the eye slows into it and never passes it),
 *  exact under reduced motion; a move away is never held, and an eye already inside zmin (the limit grew, the switch was just turned on) is held where it is, never pushed out. Returns the new distance. */
export function approach(dist, move, zmin, { reduced = false, soft = NEAR_SOFT } = {}) {
  const want = dist - move; if (!(zmin > 0) || !(move > 0) || !Number.isFinite(dist) || !Number.isFinite(move)) return want;
  if (dist <= zmin) return dist; if (reduced) return Math.max(want, zmin);
  const w = zmin * soft, z1 = zmin + w, u = dist >= z1 ? dist : z1 + w * Math.log((dist - zmin) / w), u2 = u - move;
  return u2 >= z1 ? u2 : zmin + w * Math.exp((u2 - z1) / w); }

/** dolly toward Q (the point under the cursor; null = the pivot). n is wheelAmount(). Past the minimum distance the pivot moves on with the camera. lim: { min, max } on the distance to the pivot. */
export function dollyRig(r, n, Q, lim = {}) {
  const f = Math.exp(n * K_DOLLY), C = camPos(r), q = Q || [r.x, r.y, r.z], fw = fwdOf(r.yaw, r.pitch);
  const C2 = [C[0] + (q[0] - C[0]) * (1 - f), C[1] + (q[1] - C[1]) * (1 - f), C[2] + (q[2] - C[2]) * (1 - f)];
  const d2 = clamp(r.d * f, lim.min ?? 0.05, lim.max ?? 1e9);
  if (f > 1 && r.d * f > (lim.max ?? 1e9)) return r;   // zooming out at the far limit: stay
  r.x = C2[0] + fw[0] * d2; r.y = C2[1] + fw[1] * d2; r.z = C2[2] + fw[2] * d2; r.d = d2; return r; }
/* PIVOT MODE: the wheel and the pinch change only the distance to the pivot, which never moves */
export function dollyPivot(r, n, lim = {}) { r.d = clamp(r.d * Math.exp(n * K_DOLLY), lim.min ?? 0.05, lim.max ?? 1e9); return r; }
/** the limits an item gets in pivot mode from its camera distance: [min, max] distances from its centre, and the lowest the camera may go (a little under the centre's height, so never under the floor or plinth) */
export function pivotLimits(dist) { return { min: Math.max(0.02, dist * 0.15), max: Math.max(1, dist * 8), maxPolar: Math.PI / 2 + 0.08 }; }
/** orbit by (dyaw, dpitch) round Q (null = the pivot): the camera swings round Q and turns with it */
export function orbitRig(r, dyaw, dpitch, Q, lim = {}) {
  const p2 = clamp(r.pitch + dpitch, lim.pMin ?? -1.5533, lim.pMax ?? 0.9), dp = p2 - r.pitch, C = camPos(r), q = Q || [r.x, r.y, r.z];
  let v = [C[0] - q[0], C[1] - q[1], C[2] - q[2]]; const cy = Math.cos(dyaw), sy = Math.sin(dyaw);
  v = [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy];   // about +Y by dyaw
  r.yaw += dyaw; const R = rightOf(r.yaw), cp = Math.cos(dp), sp = Math.sin(dp), dot = R[0] * v[0] + R[2] * v[2];   // about the right axis by dp (Rodrigues)
  const cr = [R[1] * v[2] - R[2] * v[1], R[2] * v[0] - R[0] * v[2], R[0] * v[1] - R[1] * v[0]];
  v = [v[0] * cp + cr[0] * sp + R[0] * dot * (1 - cp), v[1] * cp + cr[1] * sp, v[2] * cp + cr[2] * sp + R[2] * dot * (1 - cp)];
  r.pitch = p2; const fw = fwdOf(r.yaw, r.pitch); r.x = q[0] + v[0] + fw[0] * r.d; r.y = q[1] + v[1] + fw[1] * r.d; r.z = q[2] + v[2] + fw[2] * r.d; return r; }
/** pan by a screen drag of (dx, dy) pixels in a view viewH pixels tall */
export function panRig(r, dx, dy, fovDeg, viewH) { const s = 2 * r.d * Math.tan(fovDeg * Math.PI / 360) / Math.max(1, viewH), R = rightOf(r.yaw), U = upOf(r.yaw, r.pitch);
  r.x += (-R[0] * dx + U[0] * dy) * s; r.y += (-R[1] * dx + U[1] * dy) * s; r.z += (-R[2] * dx + U[2] * dy) * s; return r; }
/** fly to Q: the camera stays where it is, turns to Q and orbits round it from then on */
export function flyToRig(r, Q, fromYaw = r.yaw) { const C = camPos(r), d = Math.max(0.6, Math.hypot(Q[0] - C[0], Q[1] - C[1], Q[2] - C[2])), n = rigFrom(C, Q); n.d = d; n.yaw = unwrapAngle(n.yaw, fromYaw); Object.assign(r, n); return r; }
/** fit a sphere (centre c, radius rad) in view, keeping the heading unless o.yaw / o.pitch say otherwise */
export function frameRig(r, c, rad, fovDeg, aspect, o = {}) { const fov = fovDeg * Math.PI / 180, hf = 2 * Math.atan(Math.tan(fov / 2) * aspect), half = Math.min(fov, hf) / 2, d = clamp(rad / Math.sin(half) * 1.12, o.min ?? 0.2, o.max ?? 1e6);
  Object.assign(r, { x: c[0], y: c[1], z: c[2], d, yaw: o.yaw !== undefined ? unwrapAngle(o.yaw, r.yaw) : r.yaw, pitch: o.pitch ?? r.pitch }); return r; }

/** The OrbitControls-compatible control: new CamControls(camera, domElement); controls.target; controls.update() each frame; same limits (minDistance, maxDistance, min/maxPolarAngle, enablePan, enableDamping, autoRotate).
 *  Extra: pointUnder(x, y) -> [x, y, z] | null (set it to pick your objects; the default hits the plane y = groundY), frame(), flyTo(), home(), and the 'start' / 'change' / 'end' events. */
export class CamControls extends EventTarget {
  constructor(camera, dom, o = {}) {
    super(); const V3 = camera.position.constructor;
    Object.assign(this, { object: camera, camera, domElement: dom, enabled: true, enableDamping: false, dampingFactor: 0.07, enablePan: true, enableZoom: true, enableRotate: true, screenSpacePanning: true,
      minDistance: 0, maxDistance: Infinity, minPolarAngle: 0, maxPolarAngle: Math.PI, autoRotate: false, autoRotateSpeed: 2, groundY: 0, rate: 12, pointUnder: null, pivot: false }, o);
    if (this.pivot) this.enablePan = false;
    this.target = new V3(0, 0, 0); this._V3 = V3; this._T = null; this._S = null; this._last = null; this._drag = null; this._ptrs = new Map(); this._t0 = performance.now(); this._pad = {}; this._over = false; this._home = null; this._moved = false; this._busy = 0;
    const d = dom, on = (el, t, f, op) => { el.addEventListener(t, f, op); this._off.push(() => el.removeEventListener(t, f, op)); }; this._off = [];
    d.style.touchAction = 'none';
    on(d, 'pointerdown', (e) => this._down(e)); on(d, 'pointermove', (e) => this._move(e)); on(d, 'pointerup', (e) => this._up(e)); on(d, 'pointercancel', (e) => this._up(e));
    on(d, 'wheel', (e) => this._wheel(e), { passive: false }); on(d, 'dblclick', (e) => this._dbl(e)); on(d, 'contextmenu', (e) => e.preventDefault());
    on(d, 'pointerenter', () => { this._over = true; }); on(d, 'pointerleave', () => { this._over = false; });
    on(window, 'keydown', (e) => this._key(e)); (globalThis.__camControls ??= []).push(this); }   // the registry lets a test (or the console) find every control on a page
  // ---- state
  _read() { const c = this.camera, p = c.position, t = this.target, L = this._last;
    if (this._T && L && Math.abs(p.x - L[0]) + Math.abs(p.y - L[1]) + Math.abs(p.z - L[2]) + Math.abs(t.x - L[3]) + Math.abs(t.y - L[4]) + Math.abs(t.z - L[5]) < 1e-5) return;   // nobody moved the camera but us
    const r = rigFrom([p.x, p.y, p.z], [t.x, t.y, t.z]); this._T = r; this._S = { ...r }; if (!this._home) this._home = { ...r };
    if (this.pivot) { const q = pivotLimits(r.d); this.minDistance = q.min; this.maxDistance = q.max; this.maxPolarAngle = Math.min(this.maxPolarAngle, q.maxPolar); } }   // pivot mode: a new Fit, preset or rebuild moved the camera from outside, so the limits follow the item's size, never every drag
  _limits() { const hi = Math.PI / 2 - this.minPolarAngle, lo = Math.PI / 2 - this.maxPolarAngle; return { min: Math.max(this.minDistance, 0.01), max: this.maxDistance, pMin: clamp(-hi, -1.5533, 1.5533), pMax: clamp(-lo, -1.5533, 1.5533) }; }
  /** the world point under a screen position, or null */
  _under(cx, cy) { if (this.pointUnder) { const q = this.pointUnder(cx, cy); if (q) return Array.isArray(q) ? q : [q.x, q.y, q.z]; }
    const rc = this.domElement.getBoundingClientRect(), nx = ((cx - rc.left) / Math.max(1, rc.width)) * 2 - 1, ny = -(((cy - rc.top) / Math.max(1, rc.height)) * 2 - 1), ray = rayAt(this._T, this.camera.fov || 50, rc.width / Math.max(1, rc.height), nx, ny);
    if (ray.d[1] > -1e-4) return null; const t = (this.groundY - ray.o[1]) / ray.d[1]; if (!(t > 0.05) || t > Math.max(this._T.d * 40, 50)) return null; return [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] + ray.d[2] * t]; }
  _fire(t) { this.dispatchEvent(new Event(t)); }
  // ---- gestures
  _down(e) { if (!this.enabled) return; this._read(); this._ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { this.domElement.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
    if (this._ptrs.size === 1) { const b = e.button, shift = e.shiftKey || e.ctrlKey || e.metaKey; const pan = !this.pivot && (b === 2 || (b === 0 && shift && !e.altKey) || (b === 1 && e.shiftKey));
      this._drag = { x: e.clientX, y: e.clientY, pan, none: this.pivot && b === 2, Q: pan || this.pivot ? null : this._under(e.clientX, e.clientY), touch: e.pointerType === 'touch' }; this._moved = false; this._busy = 1; this._fire('start'); }
    else if (this._ptrs.size === 2) { const [a, b] = [...this._ptrs.values()]; this._pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; this._drag = null; } }
  _move(e) { const p = this._ptrs.get(e.pointerId); if (!p || !this.enabled) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; const T = this._T; if (!T) return;
    if (this._ptrs.size === 2 && this._pinch) { const [a, b] = [...this._ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, P = this._pinch;
      if (this.enableZoom && d > 0 && P.d > 0) { if (this.pivot) dollyPivot(T, Math.log(P.d / d) / K_DOLLY, this._limits()); else dollyRig(T, Math.log(P.d / d) / K_DOLLY, this._under(mx, my), this._limits()); } if (this.enablePan) panRig(T, mx - P.mx, my - P.my, this.camera.fov || 50, this.domElement.clientHeight); P.d = d; P.mx = mx; P.my = my; this._moved = true; return; }
    const g = this._drag; if (!g || g.none) return; if (!this._moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 3) return; this._moved = true;
    if (g.pan) { if (this.enablePan) panRig(T, dx, dy, this.camera.fov || 50, this.domElement.clientHeight); } else if (this.enableRotate) { g.travel = (g.travel || 0) + Math.hypot(dx, dy); const k = orbitGain(g.travel, e.altKey); orbitRig(T, -dx * K_ORBIT * k, -dy * K_ORBIT * k, g.Q, this._limits()); } }
  _up(e) { this._ptrs.delete(e.pointerId); try { this.domElement.releasePointerCapture(e.pointerId); } catch (x) { /* gone */ } if (this._ptrs.size < 2) this._pinch = null; if (!this._ptrs.size) { this._drag = null; if (this._busy) { this._busy = 0; this._fire('end'); } } }
  _wheel(e) { if (!this.enabled) return; e.preventDefault(); this._read(); const T = this._T; if (!T) return;
    if (!this.pivot && camPrefs.twoFingers && !e.ctrlKey && looksLikePad(e, this._pad)) { const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
      if (e.shiftKey) { if (this.enablePan) panRig(T, -dx, -dy, this.camera.fov || 50, this.domElement.clientHeight); } else if (this.enableRotate) { T.yaw += dx * 0.0042; T.pitch = clamp(T.pitch + dy * 0.0042, this._limits().pMin, this._limits().pMax); } return; }
    if (!this.enableZoom) return; if (this.pivot) dollyPivot(T, wheelAmount(e), this._limits()); else dollyRig(T, wheelAmount(e), this._under(e.clientX, e.clientY), this._limits()); this._fire('start'); this._fire('end'); }
  _dbl(e) { if (!this.enabled || this.pivot || e.button > 0) return; this._read(); const Q = this._under(e.clientX, e.clientY); if (Q) this.flyTo(Q); }
  _key(e) { if (!this.enabled || !this._over || /^(TEXTAREA|INPUT|SELECT)$/.test(e.target?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; const k = (e.key || '').toLowerCase();
    if (k === 'home') { e.preventDefault(); this.home(); } else if (k === 'f' && e.shiftKey) { e.preventDefault(); this.home(); } }
  // ---- the API a page can call
  flyTo(Q) { this._read(); flyToRig(this._T, Q, this._S.yaw); const lim = this._limits(); this._T.d = clamp(this._T.d, lim.min, lim.max); this._T.pitch = clamp(this._T.pitch, lim.pMin, lim.pMax); }
  frame(centre, radius, o = {}) { this._read(); const rc = this.domElement.getBoundingClientRect(); frameRig(this._T, [centre.x ?? centre[0], centre.y ?? centre[1], centre.z ?? centre[2]], radius, this.camera.fov || 50, rc.width / Math.max(1, rc.height), { max: this.maxDistance, ...o }); }
  /** remember the pose the page opened on; Home and Shift+F return to it */
  saveHome() { this._read(); this._home = { ...this._T }; }
  home() { this._read(); if (this._home) Object.assign(this._T, this._home, { yaw: unwrapAngle(this._home.yaw, this._S.yaw) }); }
  reset() { this.home(); }
  /** set the pose (camera position, look-at point) now, or eased */
  setView(pos, tgt, ease = false) { const r = rigFrom(pos, tgt); this._read(); if (!this._T) { this._T = r; this._S = { ...r }; } r.yaw = unwrapAngle(r.yaw, this._S.yaw); Object.assign(this._T, r); if (!ease) Object.assign(this._S, this._T); }
  /** the current state, for tests and saved views */
  getRig() { this._read(); return { ...this._S }; }
  getGoal() { this._read(); return { ...this._T }; }
  listenToKeyEvents() { }
  update(dt) { const now = performance.now(); if (dt === undefined || typeof dt !== 'number') { dt = Math.min(0.1, (now - this._t0) / 1000); } this._t0 = now; this._read(); const T = this._T, S = this._S; if (!T) return false;
    if (this.autoRotate && !this._busy && !this._ptrs.size) T.yaw -= (2 * Math.PI * this.autoRotateSpeed / 60) * dt;
    const lim = this._limits(); T.d = clamp(T.d, lim.min, lim.max); T.pitch = clamp(T.pitch, lim.pMin, lim.pMax);
    const k = this.enableDamping ? 1 - Math.exp(-dt * this.rate) : 1; let moved = 0;
    for (const q of ['x', 'y', 'z', 'd', 'yaw', 'pitch']) { const dv = T[q] - S[q]; moved += Math.abs(dv); S[q] += Math.abs(dv) < 1e-5 ? dv : dv * k; }
    const C = camPos(S), c = this.camera; c.position.set(C[0], C[1], C[2]); this.target.set(S.x, S.y, S.z); c.lookAt(this.target); this._last = [C[0], C[1], C[2], S.x, S.y, S.z];
    if (moved > 1e-4) { this._fire('change'); return true; } return false; }
  dispose() { for (const f of this._off) f(); this._off = []; const a = globalThis.__camControls; if (a) { const i = a.indexOf(this); if (i >= 0) a.splice(i, 1); } }
}
export { CamControls as OrbitControls };
