// stage.js: the front page's opening: some forty pieces standing along a misty path. The page's own scroll carries the eye from one to the next, the arrows step left and right, a drag goes round the piece in front.
// Shapes grow in a worker, nearest first; only the pieces near the eye are kept and drawn; the picture rests when nobody is there.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { elementOf, growShape } from '/pieces.js';
import { fromFile } from '/standing.js';
import { guardCompileAsync } from '/sdk/src/speed/compile-guard.js';
const { Fn, color, dot, exp, float, instancedBufferAttribute, length, max, mix, mod, mx_noise_float, positionView, positionWorld, positionWorldDirection, screenUV, smoothstep, uniform, uv, vec2, vec3 } = TSL;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

const gsap = globalThis.gsap;
export async function openStage({ canvas, pieces, at, first, onLost, calm }) {
  const time = calm ? float(0) : TSL.time;
  const phone = innerWidth < 760, KEEP = phone ? 3 : 7, FOV = 34, tan = Math.tan((FOV * Math.PI) / 360);
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true }); let ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.75);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; await renderer.init(); guardCompileAsync(renderer);
  renderer.onDeviceLost = (i) => { stop = true; onLost?.(i); };
  let stop = false; const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 200);

  // ---- the air: one colour for the haze, the horizon and the far ground, so there is no edge anywhere
  const air = uniform(new THREE.Color()), deep = uniform(new THREE.Color()), floor = uniform(new THREE.Color()), near = uniform(8), far = uniform(26), eyeAt = uniform(new THREE.Vector3()), stand = uniform(new THREE.Vector3()), wide = uniform(1.6);
  const haze = smoothstep(near, far, length(positionView));
  /* the haze glows behind the piece in front and falls dark toward the edges; the far ground, the horizon and the mist all take this one colour */
  const glow = Fn(() => { const c = screenUV.sub(vec2(0.5, 0.42)).mul(vec2(wide, 1.25)); return exp(dot(c, c).mul(-3.4)); })(), mist = mix(air.mul(0.3), air.mul(1.75), glow);
  scene.fogNode = TSL.fog(mist, haze);
  scene.backgroundNode = Fn(() => { const y = positionWorldDirection.y, n = mx_noise_float(positionWorldDirection.mul(vec3(2.2, 5, 2.2)).add(vec3(0, time.mul(0.02), 0))); return mix(mist, deep, smoothstep(0.02, 0.62, max(y, 0).add(n.mul(0.07))).mul(0.85)); })();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertNodeMaterial()); ground.receiveShadow = true;
  ground.material.colorNode = Fn(() => { const p = positionWorld.xz, n = mx_noise_float(vec3(p.x.mul(0.9), 0, p.y.mul(0.9))).mul(0.5).add(mx_noise_float(vec3(p.x.mul(5), 3, p.y.mul(5))).mul(0.25)); const q = p.sub(stand.xz), pool = exp(dot(q, q).mul(-0.055)); return floor.mul(n.mul(0.4).add(1)).mul(pool.mul(0.9).add(0.1)); })(); scene.add(ground);

  // ---- light: a warm key, a cool fill, a strong rim from behind that draws every edge
  const SUN = new THREE.Vector3(0.52, 0.72, 0.46).normalize(), key = new THREE.DirectionalLight(0xfff0dc, 3.1), rim = new THREE.DirectionalLight(0xdce8ff, 2.6), fill = new THREE.DirectionalLight(0xbccbf0, 0.7), hemi = new THREE.HemisphereLight(0xdfe8ff, 0x6a625c, 0.75);
  key.castShadow = true; key.shadow.mapSize.setScalar(phone ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 24 }); key.shadow.normalBias = 0.012; key.shadow.radius = 5;
  scene.add(key, key.target, rim, rim.target, fill, fill.target, hemi);

  // ---- motes: specks and soft discs of light in a box that travels with the eye; nothing shows depth like them
  { const n = phone ? 220 : 520, P = new Float32Array(n * 3), S = new Float32Array(n), B = [22, 7, 26]; let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) P[i * 3 + a] = R() * B[a]; S[i] = R() < 0.05 ? 0.06 + R() * 0.1 : 0.008 + R() * R() * 0.024; }
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), p = instancedBufferAttribute(new THREE.InstancedBufferAttribute(P, 3)), size = instancedBufferAttribute(new THREE.InstancedBufferAttribute(S, 1)), box = vec3(...B);
    const drift = p.add(vec3(time.mul(0.05), time.mul(0.03), 0)).add(vec3(TSL.sin(time.mul(0.3).add(p.z)).mul(0.2), 0, 0)), rel = mod(drift.sub(eyeAt.mul(vec3(1, 0, 1))), box).sub(vec3(B[0] / 2, 0.1, B[2] / 2));
    m.positionNode = rel.add(eyeAt.mul(vec3(1, 0, 1))); m.scaleNode = size;
    const d = length(uv().sub(0.5)).mul(2), soft = smoothstep(0.1, 1, d).oneMinus(), away = length(rel); m.colorNode = mix(air, color('#fff1dc'), 0.75); m.opacityNode = soft.mul(smoothstep(0.6, 2.4, away)).mul(smoothstep(7, 13, away).oneMinus()).mul(mix(0.75, 0.1, smoothstep(0.03, 0.06, size))); m.fog = false;
    const motes = new THREE.Sprite(m); motes.count = n; motes.frustumCulled = false; motes.renderOrder = 5; scene.add(motes); }

  // ---- the places: a path that weaves, so the next piece always waits in the haze beside the one in front
  let R = 6, D = 10, W = 1, H = 1; const spot = (i, out) => out.set((i % 2 ? 1 : -1) * D * 0.2, 0, -i * D), a = new THREE.Vector3(), b = new THREE.Vector3();
  const P = pieces.map((p, i) => { const g = new THREE.Group(); scene.add(g); return { ...p, i, g, state: '', mesh: null, air: new THREE.Color(p.air), deep: new THREE.Color(p.air).multiplyScalar(0.16), floor: new THREE.Color(p.air).lerp(new THREE.Color('#8b8177'), 0.06).multiplyScalar(0.95) }; });

  /** the name, large, standing behind its piece: one small quad a letter, all in one draw, so each can rise on its own */
  function nameplate(p) {
    const words = p.name.split(' '), narrow = W / H < 0.9, lines = []; for (const w of words) { const l = lines.at(-1); if (l && (l + ' ' + w).length <= (narrow ? 10 : 18)) lines[lines.length - 1] = l + ' ' + w; else lines.push(w); }
    const c = document.createElement('canvas'), x = c.getContext('2d'), px = phone ? 150 : 230, pad = Math.ceil(px * 0.12), row = Math.ceil(px * 1.3), pen = () => { x.font = `500 ${px}px Inter, ui-sans-serif, system-ui, sans-serif`; if ('letterSpacing' in x) x.letterSpacing = `${-px * 0.045}px`; x.fillStyle = '#fff'; x.textBaseline = 'middle'; }; pen();
    const wide = lines.map((l) => x.measureText(l).width), cw = Math.max(...wide) + px * 0.2, ch = lines.length * px * 0.98 + px * 0.3, L = []; let widest = 0;
    lines.forEach((l, k) => { let u = 0; for (let n = 0; n < l.length; n++) { if (l[n] === ' ') continue; const w = Math.ceil(x.measureText(l[n]).width + px * 0.05) + 2 * pad; L.push({ s: l[n], k, u, w, x: (cw - wide[k]) / 2 + x.measureText(l.slice(0, n)).width - pad, cy: (k + 0.62) * px * 0.98, y: 0, a: 0 }); u += w; } widest = Math.max(widest, u); });
    c.width = widest; c.height = lines.length * row; pen(); for (const q of L) x.fillText(q.s, q.u + pad, (q.k + 0.5) * row);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; const P3 = new Float32Array(L.length * 12), UV = new Float32Array(L.length * 8), SAY = new Float32Array(L.length * 12), I = [];
    L.forEach((q, n) => { for (let v = 0; v < 4; v++) { const r = v & 1, d = v >> 1, y = q.cy + (d ? 0.5 : -0.5) * row; P3.set([(q.x + r * q.w - cw / 2) / ch, 0.5 - y / ch, 0], (n * 4 + v) * 3); UV.set([(q.u + r * q.w) / c.width, 1 - (q.k + d) / lines.length], (n * 4 + v) * 2); SAY[(n * 4 + v) * 3 + 2] = 1 - y / ch; } I.push(n * 4, n * 4 + 2, n * 4 + 1, n * 4 + 1, n * 4 + 2, n * 4 + 3); });
    const g = new THREE.BufferGeometry(), say = new THREE.BufferAttribute(SAY, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('say', say); g.setIndex(I); g.computeBoundingSphere(); g.boundingSphere.radius += 0.5;
    const o = uniform(0), told = TSL.attribute('say', 'vec3'), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.fog = false; m.positionNode = TSL.positionLocal.add(vec3(0, told.x, 0)); m.colorNode = mix(air.mul(3.4), color('#ece8df'), 0.3); m.opacityNode = TSL.texture(t).a.mul(o).mul(told.y).mul(mix(0.5, 1, smoothstep(0, 0.75, told.z)));
    const put = () => { L.forEach((q, n) => { for (let v = 0; v < 4; v++) { SAY[(n * 4 + v) * 3] = q.y; SAY[(n * 4 + v) * 3 + 1] = q.a; } }); say.needsUpdate = true; };
    /* the letters rise one after another a moment after the piece arrives, and slip away as it leaves */
    const speak = (yes) => { mesh.userData.said = yes; gsap?.killTweensOf(L); if (calm) { for (const q of L) { q.y = 0; q.a = yes ? 1 : 0; } return put(); } mesh.userData.seen = true;
      if (yes) gsap.fromTo(L, { y: -0.3, a: 0 }, { y: 0, a: 1, duration: 0.95, ease: 'expo.out', stagger: 0.035, delay: 0.2, onUpdate: put }); else gsap.to(L, { y: 0.16, a: 0, duration: 0.26, ease: 'power2.in', stagger: 0.01, onUpdate: put }); };
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -1; mesh.userData = { o, speak, said: false, lines: lines.length, ratio: cw / ch, free() { gsap?.killTweensOf(L); t.dispose(); m.dispose(); g.dispose(); } }; return mesh;
  }
  function layPlate(p) { const m = p.plate, back = R * 0.42, wide = 2 * tan * (R + back) * (W / H) * (W / H < 0.9 ? 0.92 : 0.86), h = Math.min(wide / m.userData.ratio, (W / H < 0.9 ? 1.1 : 1.75) * (m.userData.lines > 1 ? 1.75 : 1)); m.scale.setScalar(h); m.position.set(0, (W / H < 0.9 ? 2.9 : 1.75) , -back); }

  // ---- growing: the worker first; where it cannot run, on the page between two frames
  let W0 = null, seq = 0; const wait = new Map();
  try { W0 = new Worker(new URL('./grow-worker.js', import.meta.url), { type: 'module' }); W0.onmessage = ({ data: d }) => { const j = wait.get(d.id); if (!j) return; wait.delete(d.id); d.error ? j[1](new Error(d.error)) : j[0](d); }; W0.onerror = () => { W0 = null; for (const j of wait.values()) j[1](new Error('no worker')); wait.clear(); }; } catch { W0 = null; }
  async function shapeOf(p, el) {
    if (W0) try { const d = await new Promise((ok, no) => { wait.set(++seq, [ok, no]); W0.postMessage({ id: seq, of: p.of, knobs: p.knobs }); }), g = new THREE.BufferGeometry(), shared = new Map(); for (const [n, t] of Object.entries(d.attrs)) { if (t.stride && !shared.has(t.array)) shared.set(t.array, new THREE.InterleavedBuffer(t.array, t.stride)); g.setAttribute(n, t.stride ? new THREE.InterleavedBufferAttribute(shared.get(t.array), t.itemSize, t.offset, t.normalized) : new THREE.BufferAttribute(t.array, t.itemSize, t.normalized)); } if (d.index) g.setIndex(new THREE.BufferAttribute(d.index, 1)); return g; } catch (e) { console.warn('[stage]', p.name, e.message); }
    return growShape(THREE, el, p.knobs);
  }
  const SUNU = uniform(SUN.clone());
  /* one soft current for every piece: a slow bend from the foot, a finer drift at the tips. Only the place on the picture and the shadow move, so patterns read from the shape stay on the skin */
  const swing = uniform(calm ? 0 : 1);
  function sway(mat, B, s, p) {
    const q = TSL.positionGeometry, H = Math.max(s.y, 1e-3), ph = p.i * 1.7, t = time, u = q.sub(vec3((B.min.x + B.max.x) / 2, B.min.y, (B.min.z + B.max.z) / 2)).div(H), h = u.y.clamp(0, 1), out = length(u.xz).mul(H / (Math.max(s.x, s.z) / 2)).clamp(0, 1), S = TSL.sin;
    const slow = vec3(S(t.mul(0.62).add(ph)).mul(0.7).add(S(t.mul(0.37).add(ph * 2.1)).mul(0.3)), 0, S(t.mul(0.47).add(ph * 1.4)).mul(0.8)).mul(h.mul(h)).mul(0.05);
    const fine = vec3(S(t.mul(1.25).add(u.y.mul(3.2)).add(u.x.mul(4)).add(ph)), S(t.mul(1.05).add(u.x.mul(3.6)).sub(u.z.mul(2.8)).add(ph)).mul(0.6), S(t.mul(1.4).add(u.z.mul(4)).add(u.y.mul(2.4)).add(ph))).mul(h.mul(out.mul(0.7).add(0.3))).mul(0.016);
    const off = slow.add(fine).mul(swing).mul(H * (p.sway ?? 1));
    mat.setupPositionView = () => TSL.modelViewMatrix.mul(TSL.vec4(TSL.positionLocal.add(off), 1)).xyz;
    mat.castShadowPositionNode = (mat.castShadowPositionNode ?? mat.positionNode ?? TSL.positionLocal).add(off);
    mat.receivedShadowPositionNode = (mat.receivedShadowPositionNode ?? positionWorld).add(TSL.modelWorldMatrix.mul(TSL.vec4(off, 0)).xyz.toVarying());
  }
  async function grow(p) {
    p.state = 'growing';
    try {
      if (p.file) p.element ??= await fromFile(p.file); const el = p.element ?? (await elementOf(p.of)), g = p.element ? el.geometry() : await shapeOf(p, el); if (stop) return; g.computeBoundingBox(); const B = g.boundingBox, c = B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3()), k = Math.min((p.tall ?? 2.75) / s.y, 3.1 / Math.max(s.x, s.z));
      if (!p.mat) { const made = el.material({ THREE, TSL, SUN, SUNU, L: SUNU }, { ...el.defaults, ...p.knobs }); p.mat = made.mat ?? made; p.attach = made.attach; if (!calm) sway(p.mat, B, s, p); }
      const m = new THREE.Mesh(g, p.mat); m.castShadow = m.receiveShadow = true; m.scale.setScalar(k); m.position.set(-c.x * k, -B.min.y * k - 0.01, -c.z * k); p.attach?.(m); m.frustumCulled = false; p.high = s.y * k;
      if (!p.mat.transparent) { const o = new THREE.Group(); o.add(m); await renderer.compileAsync(o, camera, scene).catch((e) => console.warn('[stage] warm', p.name, e.message)); }
      if (stop) return; p.body = new THREE.Group(); p.body.rotation.y = p.turn ?? 0; p.body.add(m); p.g.add(p.body); p.mesh = m; p.state = 'here'; if (!p.plate) { p.plate = nameplate(p); p.g.add(p.plate); } layPlate(p); wake();
      if (p.i === Math.round(at())) { await settled(); first?.(); first = null; }
    } catch (e) { p.state = 'failed'; console.error('[stage]', p.name, e); }
  }
  let busy = false; async function tend() {
    if (busy || stop) return; busy = true;
    try { for (;;) { const c = clamp(at(), 0, P.length - 1), near_ = [...P].sort((x, y) => Math.abs(x.i - c - 0.2) - Math.abs(y.i - c - 0.2)); for (const p of near_.slice(KEEP + 1)) { if (p.plate) { p.g.remove(p.plate); p.plate.userData.free(); p.plate = null; } if (p.mesh) { p.g.remove(p.body); p.mesh.geometry.dispose(); p.mesh = null; p.state = ''; } }
      const n = near_.slice(0, KEEP).find((p) => !p.state); if (!n || stop) break; await grow(n); await new Promise((r) => setTimeout(r, 60)); } } finally { busy = false; }
  }
  const settled = () => new Promise((r) => { let n = 0; const f = () => (++n > 3 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });

  // ---- the eye
  function size() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; if (!W || !H) return; const asp = W / H; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = asp;
    R = Math.max((2.75 * 1.5) / (2 * tan), (3.1 * 1.12) / (2 * tan * asp)); D = Math.max(9.5, R * 1.35); near.value = R + 1.4; far.value = R + D * 1.6; wide.value = Math.max(0.7, asp * 0.95); P.forEach((p) => { spot(p.i, p.g.position); if (p.plate) layPlate(p); }); camera.updateProjectionMatrix(); wake();
  }
  let guide = null, was = -1, rolled = 0, pos = at(), yaw = 0, pitch = 0, vy = 0, vp = 0, held = false, last = performance.now(), awake = last, on = true, raf = 0, px = 0, py = 0, mx = 0, my = 0, slow = 0;
  const wake = () => { awake = performance.now(); if (!raf && on && !stop) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  function frame(t) {
    raf = 0; if (stop || !on) return; const dt = Math.min(0.05, (t - last) / 1000) || 0.016; const gap = t - last; last = t;
    if (gap > 40 && gap < 200) slow++; else slow = Math.max(0, slow - 0.5); if (slow > 45 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); slow = 0; size(); }
    const want = clamp(at(), 0, P.length - 1), f0 = Math.floor(want), fr = want - f0, idle = t - awake; if (want !== was) { was = want; rolled = t; } const w2 = t - rolled > 260 ? Math.round(want) : f0 + ease(clamp((fr - 0.12) / 0.76, 0, 1));   /* a pause on every piece; left alone, it always lands on one */
    if (guide !== null) { pos = guide; awake = t; } else pos += (w2 - pos) * (calm ? 1 : 1 - Math.exp(-dt * 4.2)); const i = clamp(Math.floor(pos), 0, P.length - 1), j = Math.min(i + 1, P.length - 1), f = pos - i, off = Math.min(1, 2 * Math.min(f, 1 - f));
    if (!held) { yaw += vy * dt; pitch += vp * dt; vy *= Math.exp(-dt * 2.6); vp *= Math.exp(-dt * 5); if (off > 0.12) { yaw -= Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI; yaw *= Math.exp(-dt * 5); vy *= Math.exp(-dt * 5); } pitch *= Math.exp(-dt * (off > 0.12 ? 5 : 0.4)); if (!calm && off < 0.05 && Math.abs(vy) < 0.4) yaw += dt * 0.09 * clamp(1 - (idle - 14000) / 4000, 0, 1); }
    mx += (px - mx) * (1 - Math.exp(-dt * 3)); my += (py - my) * (1 - Math.exp(-dt * 3));
    spot(i, a); spot(j, b); const s = ease(f), cx = a.x + (b.x - a.x) * (f < 0.62 ? ease(f / 0.62) : 1), cz = a.z + (b.z - a.z) * f, tall = 1.3 + (W / H < 0.9 ? 0.25 : 0);
    const Y = yaw + mx * 0.09, T = clamp(0.1 + (P[i].up ?? 0) * (1 - s) + (P[j].up ?? 0) * s + pitch - my * 0.05, 0.015, 1.1), r = R * (1 + off * 0.04), lift = tall + off * 0.12;
    camera.position.set(cx + Math.sin(Y) * Math.cos(T) * r, Math.max(0.22, lift + Math.sin(T) * r), cz + Math.cos(Y) * Math.cos(T) * r); camera.lookAt(cx + (b.x - a.x) * (s - ease(Math.min(1, f / 0.62))) * 0.35, lift - (W / H < 0.9 ? 0.45 : 0.02), cz); eyeAt.value.copy(camera.position);
    const A = P[i], N = P[j]; air.value.copy(A.air).lerp(N.air, s); deep.value.copy(A.deep).lerp(N.deep, s); floor.value.copy(A.floor).lerp(N.floor, s);
    key.target.position.set(cx, 1.2, a.z + (b.z - a.z) * s); stand.value.copy(key.target.position); key.position.copy(key.target.position).addScaledVector(SUN, 11); rim.target.position.copy(key.target.position); rim.position.copy(key.target.position).add(b.set(-3.5, 4.2, -6)); fill.target.position.copy(key.target.position); fill.position.copy(key.target.position).add(b.set(-6, 2.5, 5));
    ground.position.set(camera.position.x, 0, camera.position.z);
    for (const p of P) { if (p.mesh) p.mesh.castShadow = Math.abs(p.i - pos) < 0.75; p.g.visible = !!p.mesh && p.i > pos - 1.15 && p.i < pos + 2.6; if (p.plate) { const u = p.plate.userData, d = Math.abs(p.i - pos); if (!u.said && d < 0.22 && Math.abs(p.i - w2) < 0.3) u.speak(true); else if (u.said && d > 0.26) u.speak(false); u.o.value = 0.92 * ease(clamp(1.25 - d * 1.9, 0, 1)); } if (p.plate) p.plate.visible = p.plate.userData.o.value > 0.003; if (p.plate?.visible) { p.plate.quaternion.copy(camera.quaternion); const dx = p.g.position.x - camera.position.x, dz = p.g.position.z - camera.position.z, l = (R * 0.42) / Math.hypot(dx, dz); p.plate.position.x = dx * l; p.plate.position.z = dz * l; } }
    renderer.render(scene, camera); onmove?.(pos); if (idle > 700 || Math.abs(w2 - pos) < 0.02) tend();
    if (!calm) swing.value += ((idle < 84000 ? 1 : 0) - swing.value) * (1 - Math.exp(-dt * 1.4));   /* still for good after a minute and a half with nobody there */
    if (idle < (calm ? 18500 : 90000) || Math.abs(w2 - pos) > 0.001 || held) raf = requestAnimationFrame(frame);
  }
  let onmove = null;
  const api = { size, wake, tend, pieces: P, get pos() { return pos; }, get yaw() { return yaw; }, set onmove(f) { onmove = f; }, show(v) { on = v; if (v) wake(); }, jump() { pos = at(); }, glide(v) { guide = v; wake(); }, look(x, y) { px = x; py = y; wake(); },
    drag(dx, dy, dtm) { held = true; const k = 5.2 / Math.min(W, 900); yaw -= dx * k; pitch = clamp(pitch + dy * k * 0.7, -0.09, 0.95); if (dtm > 0) { vy = vy * 0.6 - 0.4 * ((dx * k) / dtm); vp = 0; } wake(); }, drop(still) { held = false; if (still || calm) vy = 0; vy = clamp(vy, -5, 5); wake(); }, turn(v) { vy += v; wake(); } };
  size(); tend(); return api;
}
