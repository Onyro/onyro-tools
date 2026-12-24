// wind.js: THE ONE SCENE WIND. Lifted from the meshlet probe. One field for the page: a gust front travelling downwind, gust(x, z, t) = 0.5 + 0.5 sin(along / lambda * 2 pi - t * speed). Every element reads it, never its own clock or uniforms: L1 the whole tree leans (a rotation about its foot, across the wind) solid parts: their instance matrices, written on the CPU each frame (static material, meshlets take them) L2 each crown sector (4, by the angle about the trunk) bends rigidly about the fork the same: one InstancedMesh per sector; the trunk (sector 4) leans only L3 leaf and tip flutter, near the eye only (25 to 60 m) card materials only (alpha cards stay on the LOD service), in their positionNode Cards on the service take L1 and L2 in their shader from the same formula and the same clock (cardWind), so a body on meshlets and its cards on the service move as one. Solid parts never move vertices: const W = sceneWind(); strength 0.5 is the probe's look; dir in degrees (blowing toward) or [x, z] W.step(camera) once a frame (the LOD service calls it in update; a second call in the same frame does nothing); moves every rig W.gust(x, z, t), W.amp(x, z) the field on the CPU; W.nodes(THREE, TSL) -> { U, gust(x, z, t), cardWind(o) } the same on the GPU createSwayRig(THREE, W, { pivot, parts }) -> rig parts: [{ handle (lod-solid's), sector 0..4 }]; rig.add(placements, idsPerPart) -> token, rig.move(token, placements), rig.remove(token), rig.stats() splitSectors(THREE, geometry, pivotY, minTris) -> [{ geometry, sector, tris }] a body cut by triangle into 4 crown sectors and the trunk (below the fork); bakeSectors(geometry, pivotY, H) the same as a vertex attribute for cards Reduced motion: half the speed and 0.6 of the reach. Shelter (the space rule's, when one exists): W.shelter = (x, z) -> 0..1, 1 fully sheltered.
export const WIND = { lambdaPerGust: 38 / 24, gust: 24, speed: 1.7, lean: 0.035, bend: 0.09, bendRest: 0.03, flutter: 0.09, near: [25, 60], reach: [70, 110], refStrength: 0.5, period: 7200 };

/*
 * a wind clock is the uniform every swaying shader reads, and it remembers last frame's value (clock.prev, a uniform), so a material can say where its vertex was one
 * frame ago: the same sway at prevOf(clock). The first set in a frame keeps the old value as prev; when nobody sets it (paused, held) prev catches up within 0.2 s, so a still sway has no motion.
 */
export function windClock(TSL, u = null) {
  if (u?.prev) return u; u ??= TSL.uniform(0);
  const prev = TSL.uniform(u.value); let v = u.value, p = v, at = -1e9;
  Object.defineProperty(u, 'value', { configurable: true, enumerable: true, get: () => v, set: (x) => { const t = performance.now(); if (t - at > 4) p = v; v = x; if (x < p) p = x; at = t; } });
  prev.onRenderUpdate(() => (performance.now() - at < 200 ? p : v));
  u.prev = prev; return u;
}
export const prevOf = (t) => t?.prev ?? t;
/** the sway's motion this frame for the velocity fix (sdk/src/speed/upscale.js): a vertex variable a swaying positionNode assigns (last frame's sway minus this frame's, in the positionNode's space), which the
 *  fix adds to the previous position of a material with userData.swayPrev. One node for the page, so writer and reader are one variable. swayVelocityOn(): the fix is installed (read at build time). */
export const swayD = (TSL) => (globalThis.__swayD ??= TSL.property('vec3', 'swayD'));
export const swayVelocityOn = () => !!globalThis.__lensVelocityFix && !/[?&]swayvel=0/.test(globalThis.location?.search ?? '');   /* ?swayvel=0: without it (the before of the smear check) */

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const reducedMotion = () => { try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches; } catch { return false; } };

/*
 * the wind as a typed Field with swappable members. One knob (Env, Wind behaviour; saved in Life's S.wind.mode).
 * Each member is a set of numbers the one wind eases to (never a jump): rate (the wind clock's pace: every sway, flutter and the grass), gm (gust spacing x), resp (how fast the strength follows),
 * k (strength x), liquid (the wave field's share of the gust), vortex (the swirl's share of the direction), vl (swirl cell, metres). No member adds a pass except liquid (createWaveField below).
 */
export const WIND_BEHAVIOURS = {
  gusts:   { label: 'Gusts',   desc: 'Gust fronts roll downwind (the wind as it was)', rate: 1, gm: 1, resp: 0.8, k: 1, liquid: 0, vortex: 0, vl: 60 },
  liquid:  { label: 'Liquid',  desc: 'Gusts travel as ripples that spread, cross and fade; walking pushes a ring', rate: 1, gm: 1, resp: 0.8, k: 1, liquid: 1, vortex: 0, vl: 60 },
  current: { label: 'Current', desc: 'A slow, steady flow with lazy eddies, as if underwater', rate: 0.35, gm: 3, resp: 0.3, k: 0.8, liquid: 0, vortex: 0.3, vl: 90 },
  vortex:  { label: 'Vortex',  desc: 'The air turns in swirls that drift downwind', rate: 0.7, gm: 1, resp: 0.6, k: 1, liquid: 0, vortex: 1, vl: 48 },
  honey:   { label: 'Honey',   desc: 'Heavy and damped: a slow lean and a slower return', rate: 0.22, gm: 1.6, resp: 0.12, k: 1.25, liquid: 0, vortex: 0, vl: 60 },
};
export const windModeOf = (m) => (WIND_BEHAVIOURS[m] ? m : 'gusts');
/** the strength the sway reads for a wind in m/s (the Env Wind speed's own mapping, build-env-data.js strengthOf: 9 m/s is the probe's 0.5) */
export const swayStrengthOf = (ms) => (Math.max(0, +ms || 0) * 0.5) / 9;

/** THE LIQUID WIND: a height-field wave equation on a 128 x 128 grid, 2 m a cell (256 m, the sway's reach), centred on the camera and shifted a whole cell when it moves. Gusts are launched upwind as
 *  one-way pulses (so they travel downwind at c), spread and interfere; a sponge rim absorbs them; walking drops a ring at the camera's feet. Run on the CPU on purpose: the solid trees sway by instance
 *  matrices written on the CPU (createSwayRig), so the field has to be readable there with no GPU readback; the GPU reads the same numbers as an r8 texture (16 KB a frame, only while liquid). */
export function createWaveField(n = 128, cell = 2) {
  const N = n, px = new Uint8Array(N * N), sp = new Float32Array(N * N), sd = new Float32Array(N * N), RIM = 12;
  let h = new Float32Array(N * N), o = new Float32Array(N * N);   /* h now, o the step before; each substep writes the next into o, then they swap */
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.min(i, j, N - 1 - i, N - 1 - j); const q = d >= RIM ? 0 : ((RIM - d) / RIM) ** 2; sp[i + j * N] = 0.9997 - 0.12 * q; sd[i + j * N] = 1 - 0.04 * q; }   /* the damping is on the velocity (on the height it would ring like a spring); the rim also relaxes the height */
  const F = { N, cell, px, oi: 0, oj: 0, ms: 0, steps: 0, tex: null, live: false, clock: 0, next: 0, seed: 1, lx: null, lz: null, pulses: 0 };
  const rnd = () => { F.seed = (F.seed * 16807) % 2147483647; return F.seed / 2147483647; };
  const shift = (di, dj) => {
    if (Math.abs(di) >= N || Math.abs(dj) >= N) { h.fill(0); o.fill(0); return; }
    for (const A of [h, o]) { const c = A.slice(); A.fill(0); for (let j = 0; j < N; j++) { const sj = j + dj; if (sj < 0 || sj >= N) continue; for (let i = 0; i < N; i++) { const si = i + di; if (si >= 0 && si < N) A[i + j * N] = c[si + sj * N]; } } }
  };
  /** a Gaussian bump: amp at (x, z), sx along d, sy across; back > 0 puts last step's copy back metres upwind (a one-way pulse travelling along d), 0 a ring that spreads every way */
  F.bump = (x, z, amp, sx, sy, d = [1, 0], back = 0) => {
    const r = 3 * Math.max(sx, sy), i0 = Math.max(1, Math.floor((x - r) / cell - F.oi)), i1 = Math.min(N - 2, Math.ceil((x + r) / cell - F.oi)), j0 = Math.max(1, Math.floor((z - r) / cell - F.oj)), j1 = Math.min(N - 2, Math.ceil((z + r) / cell - F.oj));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const wx = (F.oi + i) * cell - x, wz = (F.oj + j) * cell - z, a = wx * d[0] + wz * d[1], c = -wx * d[1] + wz * d[0], k = i + j * N, g = Math.exp(-0.5 * ((c / sy) ** 2)) * amp;
      h[k] += g * Math.exp(-0.5 * ((a / sx) ** 2)); o[k] += g * Math.exp(-0.5 * (((a + back) / sx) ** 2));
    }
  };
  /** one frame: c m/s, d unit vector it blows toward, cam {x, z}, every: seconds between gusts, width: a gust across the wind (m) */
  F.step = (dt, { c, d, cam, every, width, walk = true }) => {
    const t0 = performance.now(); dt = Math.min(0.05, Math.max(0, dt)); F.live = true;
    const ci = Math.round((cam?.x ?? 0) / cell) - N / 2, cj = Math.round((cam?.z ?? 0) / cell) - N / 2;
    if (ci !== F.oi || cj !== F.oj) { shift(ci - F.oi, cj - F.oj); F.oi = ci; F.oj = cj; }
    const sub = Math.max(1, Math.ceil((c * dt) / cell / 0.5)), ds = dt / sub, r2 = ((c * ds) / cell) ** 2;
    F.clock += dt;
    if (F.clock >= F.next) {   /* a gust: a pulse 0.4 of the grid upwind of the eye, a little to one side, travelling downwind */
      const R = 0.4 * N * cell, lat = (rnd() - 0.5) * 0.5 * N * cell, x = (cam?.x ?? 0) - d[0] * R - d[1] * lat, z = (cam?.z ?? 0) - d[1] * R + d[0] * lat;
      F.bump(x, z, 0.8 + 0.4 * rnd(), 5, width * (0.7 + 0.6 * rnd()), d, c * ds); F.next = F.clock + every * (0.6 + 0.8 * rnd()); F.pulses++;
    }
    if (walk && cam && F.lx != null && Math.hypot(cam.x - F.lx, cam.z - F.lz) > 0.6) { F.bump(cam.x, cam.z, 0.35, 2.5, 2.5); F.lx = cam.x; F.lz = cam.z; }
    else if (cam && F.lx == null) { F.lx = cam.x; F.lz = cam.z; }
    for (let s = 0; s < sub; s++) {
      for (let j = 1; j < N - 1; j++) { const row = j * N; for (let i = 1; i < N - 1; i++) { const k = row + i, v = h[k]; o[k] = (v + (v - o[k]) * sp[k] + r2 * (h[k - 1] + h[k + 1] + h[k - N] + h[k + N] - 4 * v)) * sd[k]; } }
      const t = h; h = o; o = t;
    }
    for (let k = 0; k < N * N; k++) { const g = 0.25 + 0.75 * h[k]; px[k] = g <= 0 ? 0 : g >= 1 ? 255 : (g * 255) | 0; }
    if (F.tex) F.tex.needsUpdate = true;
    F.steps++; F.ms = F.steps === 1 ? performance.now() - t0 : F.ms * 0.9 + (performance.now() - t0) * 0.1;
  };
  F.clear = () => { h.fill(0); o.fill(0); px.fill(64); F.live = false; F.lx = null; if (F.tex) F.tex.needsUpdate = true; };
  /** the gust 0..1 at a world point (bilinear), the same number the GPU reads */
  F.gust = (x, z) => {
    const u = x / cell - F.oi, v = z / cell - F.oj, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return 0.25;
    const fu = u - i, fv = v - j, k = i + j * N, a = h[k] + (h[k + 1] - h[k]) * fu, b = h[k + N] + (h[k + N + 1] - h[k + N]) * fu, g = 0.25 + 0.75 * (a + (b - a) * fv);
    return g < 0 ? 0 : g > 1 ? 1 : g;
  };
  /** the raw height at a world point (the crest test reads it) */
  F.height = (x, z) => { const i = Math.round(x / cell - F.oi), j = Math.round(z / cell - F.oj); return i < 0 || j < 0 || i >= N || j >= N ? 0 : h[i + j * N]; };
  px.fill(64); return F;
}

/** the page's one wind (globalThis.__wind) */
export function sceneWind() {
  if (globalThis.__wind) return globalThis.__wind;
  const rm = reducedMotion();
  const W = {
    on: true, strength: WIND.refStrength, target: WIND.refStrength, dir: [0.8, 0.6], gustSize: WIND.gust, lambda: WIND.gust * WIND.lambdaPerGust, rm, t: 0, last: -1, rigs: new Set(), shelter: null, ms: 0, frames: 0, U: null,
    mode: 'gusts', P: { ...WIND_BEHAVIOURS.gusts }, wx: null, wave: null, vph: 0, lifeDir: [0.8, 0.6],
    set({ strength, dir, gust, on, mode } = {}) {
      if (on != null) W.on = !!on; if (strength != null) W.target = Math.max(0, +strength);
      if (dir != null) { if (typeof dir === 'number') { const a = dir * Math.PI / 180; W.lifeDir = [Math.sin(a), -Math.cos(a)]; } else { const l = Math.hypot(dir[0], dir[1]) || 1; W.lifeDir = [dir[0] / l, dir[1] / l]; } if (!W.wxWins()) W.dir = W.lifeDir; }
      if (gust != null) { W.gustSize = +gust; W.lambda = Math.max(4, W.gustSize * WIND.lambdaPerGust * W.P.gm); }
      if (mode != null) W.mode = windModeOf(mode);
      W.sync(); return W;
    },
    /* the weather's wind (weather/core.js, each update): m/s and the unit vector it blows toward. The stronger of the scene's wind (Env and Life) and the weather's drives the sway */
    fromWeather(ms, d) { W.wx = { s: swayStrengthOf(ms), d: [d[0], d[1]], at: performance.now() }; return W; },
    own: false,
    wxWins() { const x = W.wx; return !W.own && !!x && performance.now() - x.at < 1500 && x.s > W.target; },
    /** the strength the sway takes now (before the damping), the stronger wind, times the behaviour's k: the grass reads it (web/build-life.js) so trees and grass follow one number */
    get live() { const x = W.wxWins() ? W.wx.s : W.target; return (W.on ? x : 0) * W.P.k; },
    /** the direction at a point: the wind's, turned by the behaviour's swirl (Taylor-Green cells vl metres across, drifting downwind) */
    dirAt(x, z) {
      const v = W.P.vortex, d = W.dir; if (v < 0.01) return d; const k = 6.2832 / W.P.vl, xx = x - d[0] * W.vph, zz = z - d[1] * W.vph;
      const tx = Math.sin(k * xx) * Math.cos(k * zz), tz = -Math.cos(k * xx) * Math.sin(k * zz), ax = d[0] * (1 - 0.85 * v) + tx * 1.5 * v, az = d[1] * (1 - 0.85 * v) + tz * 1.5 * v, l = Math.hypot(ax, az) || 1;
      return [ax / l, az / l];
    },
    /** the share of the probe's motion: the scene's strength over 0.5, reduced motion 0.6 */
    get k() { return (W.on ? W.strength / WIND.refStrength : 0) * (W.rm ? 0.6 : 1) * W.qk * W.P.k; },
    qk: (() => { try { const v = new URLSearchParams(globalThis.location?.search ?? '').get('wind'); return v == null ? 1 : Math.max(0, +v || 0); } catch { return 1; } })(),   /* ?wind=0 stills it (a check), ?wind=2 doubles it */
    gust(x, z, t = W.t) { const g = 0.5 + 0.5 * Math.sin(((x * W.dir[0] + z * W.dir[1]) / W.lambda) * 6.2832 - t * WIND.speed), q = W.P.liquid; return q > 0.001 && W.wave ? g + (W.wave.gust(x, z) - g) * q : g; },
    /* how much of the motion a point gets: k, faded out between reach[0] and reach[1] from the eye, less where sheltered */
    amp(x, z, cam) { let a = W.k; if (!a) return 0; if (cam) { const d = Math.hypot(x - cam.x, z - cam.z); if (d >= WIND.reach[1]) return 0; a *= 1 - sstep(WIND.reach[0], WIND.reach[1], d); } if (W.shelter) a *= 1 - Math.min(1, Math.max(0, W.shelter(x, z))); return a; },
    sync() {
      const U = W.U; if (!U) return; U.t.value = W.t; U.k.value = W.k; U.dir.value.set(W.dir[0], W.dir[1]); U.lam.value = W.lambda; if (W.cam) U.cam.value.copy(W.cam);
      U.liq.value = W.wave?.live ? W.P.liquid : 0; U.vort.value = W.P.vortex; U.vl.value = W.P.vl; U.vph.value = W.vph;
      if (W.wave) { const F = W.wave; U.wc.value.set((F.oi - 0.5) * F.cell, (F.oj - 0.5) * F.cell, F.N * F.cell); }
    },
    /** the behaviour's numbers ease to the chosen member's (about a second; the liquid's share and the swirl fade in and out, never a jump), then the weather, then the wave field (only while liquid) */
    behave(dt) {
      const B = WIND_BEHAVIOURS[W.mode] ?? WIND_BEHAVIOURS.gusts, e = W.rm ? 1 : 1 - Math.exp(-dt / 0.9), P = W.P;
      for (const key of ['rate', 'gm', 'resp', 'k', 'liquid', 'vortex', 'vl']) P[key] += (B[key] - P[key]) * e;
      if (Math.abs(P.liquid - B.liquid) < 0.01) P.liquid = B.liquid; if (Math.abs(P.vortex - B.vortex) < 0.01) P.vortex = B.vortex;
      W.lambda = Math.max(4, W.gustSize * WIND.lambdaPerGust * P.gm); W.vph = (W.vph + dt * 1.2 * P.rate) % 1e4;
      W.dir = W.wxWins() ? W.wx.d : W.lifeDir;
      if (P.liquid > 0.001) {
        W.wave ??= createWaveField(128, 2); if (W.waveTex && W.wave.tex !== W.waveTex) { W.waveTex.image.data = W.wave.px; W.wave.tex = W.waveTex; }
        const ms = (W.strength / WIND.refStrength) * 9, c = Math.max(2, Math.min(30, 1.2 * ms));
        W.wave.step(dt * P.rate, { c, d: W.dir, cam: W.cam, every: Math.max(2.5, (3 * W.lambda) / c), width: Math.max(12, W.gustSize * 1.5) }); W.waveC = c;
      } else if (W.wave?.live) W.wave.clear();
    },
    /** once a frame: the clock (its own, so every element reads one time), the damped strength, then every rig */
    step(camera) {
      const now = performance.now(); if (W.last >= 0 && now - W.last < 4) return; const dt = (W.last < 0 ? 1 / 60 : Math.min(0.1, (now - W.last) / 1000)) * (globalThis.__lensPace ?? 1); W.last = now;   /* Hold the wind eases time itself to a stop (sdk/src/lens/rest-gate.js createPace) */
      /*
 * globalThis.__lensFrozen) holds the one wind too. Before, the clock and the rigs ran on while the page,
 * paused, drew no idle frames:
 */
      if (globalThis.__lensFrozen) { W.frozen = (W.frozen ?? 0) + 1; const c = camera?.position ?? camera ?? null; if (c) W.cam = c; for (const r of W.rigs) r.step(W, W.cam, true); return; }   /* held: no motion, but near and far levels still follow the eye */
      const cam = camera?.position ?? camera ?? null; if (cam) W.cam = cam;
      const tw = performance.now(); W.behave(dt); W.fieldMs = W.fieldMs == null ? performance.now() - tw : W.fieldMs * 0.9 + (performance.now() - tw) * 0.1;
      W.t = (W.t + dt * (W.rm ? 0.5 : 1) * W.P.rate) % WIND.period; W.strength += ((W.wxWins() ? W.wx.s : W.target) - W.strength) * Math.min(1, dt * W.P.resp);   /* heavily damped: a new strength arrives over a couple of seconds (honey: much longer) */
      const t0 = performance.now(); for (const r of W.rigs) r.step(W, W.cam); W.sync(); W.ms = W.ms * 0.9 + (performance.now() - t0) * 0.1; W.frames++;
    },
    /** the field on the GPU (one set of uniforms for the page) */
    nodes(THREE, TSL) {
      if (W.N) return W.N; const { uniform, float, vec3, sin, cos, cross, dot, smoothstep, length, Fn, attribute, positionGeometry } = TSL;
      const U = (W.U = { t: windClock(TSL), k: uniform(1), dir: uniform(new THREE.Vector2(0.8, 0.6)), lam: uniform(W.lambda), cam: uniform(new THREE.Vector3()),
        liq: uniform(0), vort: uniform(0), vl: uniform(60), vph: uniform(0), wc: uniform(new THREE.Vector3(-128, -128, 256)) });
      /* the liquid wind's gust (the wave field, an r8 texture written by createWaveField) and the swirl; with liq and vort at 0 every sway is the one it was */
      const WT = (W.waveTex = new THREE.DataTexture(new Uint8Array(128 * 128).fill(64), 128, 128, THREE.RedFormat, THREE.UnsignedByteType));
      WT.magFilter = WT.minFilter = THREE.LinearFilter; WT.generateMipmaps = false; WT.wrapS = WT.wrapT = THREE.ClampToEdgeWrapping; WT.needsUpdate = true;
      const { texture, vec2, normalize, mix } = TSL;
      const waveG = (x, z) => texture(WT, vec2(x.sub(U.wc.x).div(U.wc.z), z.sub(U.wc.y).div(U.wc.z))).level(0).x;
      const front = (x, z, t) => sin(x.mul(U.dir.x).add(z.mul(U.dir.y)).div(U.lam).mul(6.2832).sub(t.mul(WIND.speed))).mul(0.5).add(0.5);
      const gust = (x, z, t) => mix(front(x, z, t), waveG(x, z), U.liq);
      /** the wind's direction at a world point (vec2): the mean wind turned by the swirl; at vort 0 it is U.dir */
      const dirAt = (x, z, d = U.dir) => { const kk = float(6.2832).div(U.vl), xx = x.sub(d.x.mul(U.vph)).mul(kk), zz = z.sub(d.y.mul(U.vph)).mul(kk), tg = vec2(sin(xx).mul(cos(zz)), cos(xx).mul(sin(zz)).negate());
        return normalize(d.mul(float(1).sub(U.vort.mul(0.85))).add(tg.mul(U.vort.mul(1.5))).add(vec2(1e-5, 0))); };
      const rot = (a, th, v) => { const c = cos(th), s = sin(th); return v.mul(c).add(cross(a, v).mul(s)).add(a.mul(dot(a, v)).mul(float(1).sub(c))); };
      /** a card's position in its kind's local space: L2 (its sector bends about the fork) then L1 (the lean), both about the axis across the wind turned into the instance's frame, then L3 (tips, near).
       *  o: { position (instance world position node), qInv (v) -> v in the instance frame, scale, sector: 'wsec' vec3 attribute (sector, pivot y, height) } */
      const cardWind = (o) => Fn(() => {
        const p = o.local ?? positionGeometry, ws = o.sectors === false ? vec3(4, 0, 6) : attribute('wsec', 'vec3'), g = ws.x, piv = vec3(0, ws.y, 0), ip = o.position;   /* sectors: false, the whole plant leans (L1 only) */
        const still = o.still ? float(1).sub(float(o.still)) : float(1);   /* an impostor bake draws the card at rest */
        const d = length(ip.xz.sub(U.cam.xz)), A = U.k.mul(float(1).sub(smoothstep(WIND.reach[0], WIND.reach[1], d))).mul(still).toVar('windA');
        const dw = dirAt(ip.x, ip.z).toVar('windDw'), al = o.qInv(vec3(dw.y.negate(), 0, dw.x)).toVar('windAx');
        const lean = gust(ip.x, ip.z, U.t).mul(WIND.lean).mul(A);
        const th = gust(ip.x.add(g.mul(3.1)), ip.z.sub(g.mul(2.3)), U.t.sub(g.mul(0.55))).mul(WIND.bend).sub(WIND.bendRest).mul(A).mul(float(1).sub(g.greaterThan(3.5)));
        const p2 = rot(al, lean, piv.add(rot(al, th, p.sub(piv))));
        if (o.flutter === false) return p2;   /* a solid part on the service: rigid, no flutter */
        const tip = smoothstep(0.35, 1.0, attribute('uw', 'float')), near = float(1).sub(smoothstep(WIND.near[0], WIND.near[1], d));
        const fl = sin(U.t.mul(5.3).add(p.x.mul(7.1)).add(p.y.mul(5.3)).add(p.z.mul(6.2))).mul(0.5).add(sin(U.t.mul(8.7).add(p.x.mul(11.0)).sub(p.z.mul(9.0))).mul(0.5));
        const gw = gust(ip.x, ip.z, U.t), dirL = o.qInv(vec3(dw.x, 0.25, dw.y));
        return p2.add(dirL.mul(gw.mul(0.6).add(fl.mul(0.4))).mul(tip).mul(near).mul(U.k).mul(still).mul(ws.z.mul(WIND.flutter / 6)));   /* L3: the probe's 0.09 local units on a 6 m tree, as a share of the kind's height */
      })();
      /** blend(x, z, g0): any sway's own gust (0..1) mixed with the liquid wind's at that point; dirAt(x, z, d): its direction turned by the swirl. Both are the identity while the behaviour is Gusts */
      const blend = (x, z, g0) => mix(g0, waveG(x, z), U.liq);
      W.N = { U, gust, front, blend, dirAt, rot, cardWind }; W.sync(); return W.N;
    },
  };
  globalThis.__wind = W; return W;
}

/** a body cut by triangle centroid into the 4 crown sectors (by the angle about the trunk) and the trunk (sector 4, below pivotY): the probe's five parts */
export function splitSectors(THREE, geometry, pivotY, minTris = 0) {
  const pos = geometry.attributes.position, idx = geometry.index ? geometry.index.array : Uint32Array.from({ length: pos.count }, (_, i) => i), lists = [[], [], [], [], []];
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; lists[sectorOf((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3, pivotY)].push(a, b, c); }
  /* a part too small for meshlets (minTris) joins the trunk (it then leans, not bends); a trunk still too small: the whole body is one part that leans (L1 only) */
  if (minTris) { for (let g = 0; g < 4; g++) if (lists[g].length && lists[g].length / 3 < minTris) { lists[4].push(...lists[g]); lists[g] = []; } if (lists[4].length && lists[4].length / 3 < minTris) { const all = lists.flat(); lists.fill([]); lists[4] = all; } }
  return lists.map((list, sector) => {
    if (!list.length) return null; const map = new Map(), keep = []; const ix = new Uint32Array(list.length);
    for (let i = 0; i < list.length; i++) { let n = map.get(list[i]); if (n === undefined) { n = keep.length; map.set(list[i], n); keep.push(list[i]); } ix[i] = n; }
    const g = new THREE.BufferGeometry();
    for (const [k, at] of Object.entries(geometry.attributes)) { const sz = at.itemSize, src = at.array, o = new src.constructor(keep.length * sz); for (let i = 0; i < keep.length; i++) for (let j = 0; j < sz; j++) o[i * sz + j] = src[keep[i] * sz + j]; g.setAttribute(k, new THREE.BufferAttribute(o, sz, at.normalized)); }
    g.setIndex(new THREE.BufferAttribute(keep.length > 65535 ? ix : Uint16Array.from(ix), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData = { ...geometry.userData }; return { geometry: g, sector, tris: list.length / 3 };
  }).filter(Boolean);
}
export const sectorOf = (x, y, z, pivotY) => (y < pivotY ? 4 : Math.min(3, Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 4)));
/** the same five parts as a vertex attribute for cards (wsec: sector by the triangle's centroid, the pivot y, the kind's height), so the card shader bends each with its sector */
export function bakeSectors(THREE, geometry, pivotY, H) {
  const pos = geometry.attributes.position, n = pos.count, w = new Float32Array(n * 3), idx = geometry.index ? geometry.index.array : Uint32Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2], s = sectorOf((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3, pivotY); for (const v of [a, b, c]) w[v * 3] = s; }
  for (let v = 0; v < n; v++) { w[v * 3 + 1] = pivotY; w[v * 3 + 2] = H; }
  geometry.setAttribute('wsec', new THREE.BufferAttribute(w, 3)); return geometry;
}

/*
 * L1 and L2 on the CPU for solid parts drawn by lod-solid handles: per placement the rest transform T Q S, then each frame  T Q S  R(a, lean)  [P R(a, th_sector) P^-1]  with a the axis across the wind
 * in the placement's own frame (the card shader's exact order). Placements past the reach are written once at rest and then left alone.
 */
/*
 * LEVELS. A part may carry `level` (0 near, 1 far): a placement shows the parts of one level, by its distance to the eye (rig.far metres, 10 % hysteresis), and the others hold a
 * zero matrix, written once when it switches.
 */
/*
 * breath = breath.js rigBreath(knobs), a function (x, z, t, share) -> [across, up]: the copy swells and settles about its foot as it leans (the same phase as the shader's breath), in the matrix it
 * is written anyway; meshlets draw static clusters, so this is their whole breath. It breathes in a dead calm too, never under reduced motion, and fades out with the reach. None: every matrix as before.
 */
export function createSwayRig(THREE, W, { pivot = 0, parts = [], still = false, far = 0, breath = null } = {}) {
  const BR = typeof breath === 'function' ? breath : null, breathK = (x, z, cam) => { if (!BR || W.rm) return 0; const d = cam ? Math.hypot(x - cam.x, z - cam.z) : 0; return 1 - sstep(WIND.reach[0], WIND.reach[1], d); };
  const toks = new Set(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _aw = new THREE.Vector3(), _L = new THREE.Matrix4(), _G = new THREE.Matrix4(), _M = new THREE.Matrix4(), _T = new THREE.Matrix4(), _Y = new THREE.Vector3(0, 1, 0);
  const S = { placements: 0, moving: 0, writes: 0, far: 0, switches: 0 }, Z = new THREE.Matrix4().makeScale(0, 0, 0), LV = parts.some((pp) => pp.level != null);
  const restOf = (t) => { const B = new THREE.Matrix4(); _q.copy(t.q ? _q.set(t.q[0], t.q[1], t.q[2], t.q[3]) : _q.setFromAxisAngle(_Y, t.yaw ?? 0)); const s = t.scale ?? 1; B.compose(_p.set(t.x, t.y ?? 0, t.z), _q, _s.set(s, s, s)); const fj = 0.85 + 0.3 * (((Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453) % 1 + 1) % 1); return { B, qi: _q.clone().invert(), x: t.x, z: t.z, s, fj, rest: false }; };   /* fj: each placement's own switch distance (0.85 to 1.15 of rig.far), so the near-to-mid hand-over is no visible line */
  const rig = {
    parts, pivot, far,
    add(list, ids) { const tok = { P: list.map(restOf), ids, dead: false }; toks.add(tok); S.placements += list.length; return tok; },
    move(tok, list) { if (!tok || tok.dead) return; list.forEach((t, i) => { if (tok.P[i]) { Object.assign(tok.P[i], restOf(t)); tok.P[i].sw = true; } }); },
    remove(tok) { if (!tok || tok.dead) return; tok.dead = true; toks.delete(tok); S.placements -= tok.P.length; },
    step(Wd, cam, hold = false) {
      let moving = 0, nfar = 0; const touched = new Set();   /* pose(id, m, !P.sw): a copy moved, or its level changed since the last step (P.sw), is a placement, not a lean (lod-solid.js pose) */ _aw.set(-Wd.dir[1], 0, Wd.dir[0]); const F = rig.far, SW = (Wd.P?.vortex ?? 0) > 0.01 && !!Wd.dirAt;
      /* off: a part of the other level (written as a zero matrix only on the frame its placement switches) */
      const off = (j, P, id) => { const l = parts[j].level; if (l == null || l === P.lv) return false; if (P.sw) { parts[j].handle.pose(id, Z); touched.add(parts[j].handle); } return true; };
      for (const tok of toks) for (let i = 0; i < tok.P.length; i++) {
        const P = tok.P[i];
        if (LV) { const L = P.lv ?? -1, d = F > 0 && cam ? Math.hypot(P.x - cam.x, P.z - cam.z) : 0, Fp = F * (P.fj ?? 1), nl = F <= 0 || !cam ? 0 : L === 1 ? (d < Fp * 0.92 ? 0 : 1) : (d > Fp * 1.08 ? 1 : 0); if (nl !== L) { P.lv = nl; P.sw = true; P.rest = false; S.switches++; } if (P.lv === 1) nfar++; }
        const A = still || hold ? 0 : Wd.amp(P.x, P.z, cam);
        const bk = still || hold ? 0 : breathK(P.x, P.z, cam);
        if (A <= 0 && bk <= 0) { if (P.rest) continue; P.rest = true; for (let j = 0; j < parts.length; j++) { if (off(j, P, tok.ids[j][i])) continue; parts[j].handle.pose(tok.ids[j][i], P.B, !P.sw); touched.add(parts[j].handle); } P.sw = false; continue; }
        P.rest = false; moving++; if (SW) { const d = Wd.dirAt(P.x, P.z); _a.set(-d[1], 0, d[0]).applyQuaternion(P.qi); } else _a.copy(_aw).applyQuaternion(P.qi);   /* a swirling wind (vortex, current): each tree leans across its own direction */
        _L.makeRotationAxis(_a, Wd.gust(P.x, P.z) * WIND.lean * A); _M.multiplyMatrices(P.B, _L); if (bk > 0) { const [sx, sy] = BR(P.x, P.z, Wd.t, bk); _M.scale(_s.set(sx, sy, sx)); }
        for (let j = 0; j < parts.length; j++) {
          if (off(j, P, tok.ids[j][i])) continue;
          const g = parts[j].sector, h = parts[j].handle; if (g >= 4) { h.pose(tok.ids[j][i], _M, !P.sw); touched.add(h); continue; }
          const th = (Wd.gust(P.x + g * 3.1, P.z - g * 2.3, Wd.t - g * 0.55) * WIND.bend - WIND.bendRest) * A;
          _G.makeRotationAxis(_a, th); const e = _G.elements; e[12] = -(e[4] * pivot); e[13] = pivot - e[5] * pivot; e[14] = -(e[6] * pivot);   /* P R P^-1 about (0, pivot, 0) */
          h.pose(tok.ids[j][i], _T.multiplyMatrices(_M, _G), !P.sw); touched.add(h);
        }
        P.sw = false;
      }
      for (const h of touched) h.posed(); S.moving = moving; S.far = nfar; S.writes += touched.size;
    },
    stats: () => ({ ...S }),
    dispose() { toks.clear(); W.rigs.delete(rig); },
  };
  W.rigs.add(rig); return rig;
}


// ===================================================================================================================================================================================================== THE WEATHER'S WIND. The sway above is the trees' travelling gust front; this half is the mean wind in metres per second with gust patches (value noise slid downwind) that rain, snow, clouds and the weather state read, on the CPU and the GPU. Kept as it was, so the weather looks the same. ===================================================================================================================================================================================================== wind-field.js: one wind field the whole scene reads, on the CPU (wind(x, z, t)) and on the GPU (node(xz)), with gusts that travel across the land. Also the shared noise texture and integer hashes every weather module uses, so the CPU answers (wetness, snowCover, wind) match the shaders exactly. MIT. How the wind works: a mean wind (speed, direction) plus gust puffs. The puffs are a smooth noise laid out in the wind's own frame (stretched across it) and slid downwind at gustSpeed × the wind speed, so a gust is a patch of stronger wind you can watch crossing a field. A finer noise turns the direction a little inside each gust.

const N = 256;   // noise texture size (tileable)

// ---- the shared noise texture: RGBA8, 256², tileable, made here once (makeNoise); CPU twin = sample(u, v, channel):
//   .r noise8: value noise, 8 cells across, 0..1; read by the wind gusts, rain-curtain shapes
//   .g noise32: value noise, 32 cells across, 0..1; read by gust direction turn, surface patches (n2), curtain streaks
//   .b fbm: 8+16+32 cells, 0..1; read by surface patches (n1: drying, puddles, snow), the sky's cloud deck
//   .a white: per-texel white noise, 0..1; read by snow glints
export function makeNoise(THREE) {
  const data = new Uint8Array(N * N * 4), f = new Float32Array(N * N * 4);
  const lattice = (cells, seed) => { const a = new Float32Array(cells * cells); let s = seed >>> 0;
    for (let i = 0; i < a.length; i++) { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; s ^= s >>> 12; a[i] = (s >>> 8) / 16777216; } return a; };
  const q = t => t * t * t * (t * (t * 6 - 15) + 10);
  const value = (lat, cells, x, y) => { const fx = x * cells / N, fy = y * cells / N, ix = Math.floor(fx), iy = Math.floor(fy), tx = q(fx - ix), ty = q(fy - iy);
    const g = (i, j) => lat[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
    const a = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * tx, b = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * tx; return a + (b - a) * ty; };
  const L8 = lattice(8, 11), L32 = lattice(32, 23), L16 = lattice(16, 37), L8b = lattice(8, 41), L32b = lattice(32, 53), W = lattice(N, 71);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    f[i] = value(L8, 8, x, y); f[i + 1] = value(L32, 32, x, y);
    f[i + 2] = (value(L8b, 8, x, y) * 0.55 + value(L16, 16, x, y) * 0.3 + value(L32b, 32, x, y) * 0.15);
    f[i + 3] = W[y * N + x];
  }
  // stretch each channel to the full 0..1 range so thresholds mean the same thing on every channel
  for (let c = 0; c < 4; c++) { let lo = 1, hi = 0; for (let i = c; i < f.length; i += 4) { lo = Math.min(lo, f[i]); hi = Math.max(hi, f[i]); }
    for (let i = c; i < f.length; i += 4) data[i] = Math.round((f[i] - lo) / (hi - lo) * 255); }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;
  // CPU twin of a bilinear, repeating texture fetch (texel centres at half-integers, as on the GPU)
  const sample = (u, v, c) => { const x = u * N - 0.5, y = v * N - 0.5, ix = Math.floor(x), iy = Math.floor(y), tx = x - ix, ty = y - iy;
    const g = (i, j) => data[((((j % N) + N) % N) * N + (((i % N) + N) % N)) * 4 + c] / 255;
    const a = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * tx, b = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * tx; return a + (b - a) * ty; };
  return { tex, sample, size: N };
}

// ---- integer hashes (deterministic WGSL; lowbias32 by Chris Wellons, public domain)
export function hashes(TSL) {
  const { Fn, uint, float, int } = TSL;
  const hu = Fn(([x0]) => {
    const x = uint(x0).toVar();
    x.assign(x.bitXor(x.shiftRight(16))); x.assign(x.mul(uint(0x7feb352d)));
    x.assign(x.bitXor(x.shiftRight(15))); x.assign(x.mul(uint(0x846ca68b)));
    x.assign(x.bitXor(x.shiftRight(16)));
    return x;
  });
  const toF = x => float(x.shiftRight(8)).mul(1 / 16777216);
  const h1 = Fn(([i]) => toF(hu(uint(i))));                                   // uint -> [0,1)
  const h2 = Fn(([i, j]) => toF(hu(uint(i).add(hu(uint(j).add(uint(0x9e3779b9)))))));   // two uints -> [0,1)
  const cell = v => uint(int(TSL.floor(v)));                                  // float cell coord -> uint bits (negatives wrap)
  return { hu, h1, h2, cell };
}

// ---- the wind field
export function createWindField({ THREE, TSL, noise, knobs }) {
  const { uniform, vec2, vec3, float, texture, smoothstep, cos, sin, Fn } = TSL;
  const k = { windSpeed: 3, windDir: 40, gustiness: 0.35, gustSize: 60, gustSpeed: 1.2, ...knobs };
  const U = {
    dir: uniform(new THREE.Vector2(1, 0)), speed: uniform(3), gustiness: uniform(0.35), gustSize: uniform(60),
    gustOffset: uniform(0), offset: uniform(new THREE.Vector2()), time: uniform(0),
  };
  let gustOffset = 0, t = 0; const offset = new THREE.Vector2();

  // the field in the wind's frame: along = downwind distance less how far the gusts have travelled
  function sample(x, z, tAt) {
    const a = k.windDir * Math.PI / 180, dx = Math.cos(a), dz = Math.sin(a);
    const go = tAt === undefined ? gustOffset : gustOffset + (tAt - t) * k.gustSpeed * k.windSpeed;
    const along = x * dx + z * dz - go, across = -x * dz + z * dx;
    const u = along / (k.gustSize * 8), v = across / (k.gustSize * 8 * 1.6);
    const n = noise.sample(u, v, 0), m = noise.sample(u * 3.1 + 0.37, v * 3.1 + 0.71, 1);
    const g = smooth(0.42, 0.82, n), s = k.windSpeed * (1 + k.gustiness * (1.7 * g - 0.45));
    const turn = (m - 0.5) * k.gustiness * 0.9, ca = Math.cos(turn), sa = Math.sin(turn);
    return { x: (dx * ca - dz * sa) * s, z: (dz * ca + dx * sa) * s, speed: s, gust: g };
  }
  // GPU twin, out vec3 (wind):
  //   .x wind x: m/s along world x;  .y wind z: m/s along world z (the vector is horizontal; .y is NOT height)
  //   .z gust: 0 calm .. 1 inside a gust
  // read by rain streaks, snow flakes, the test grass and trees
  const node = Fn(([xz]) => {
    const d = U.dir, along = xz.x.mul(d.x).add(xz.y.mul(d.y)).sub(U.gustOffset), across = xz.y.mul(d.x).sub(xz.x.mul(d.y));
    const uv = vec2(along.div(U.gustSize.mul(8)), across.div(U.gustSize.mul(8 * 1.6)));
    const n = texture(noise.tex, uv).level(0).x, m = texture(noise.tex, uv.mul(3.1).add(vec2(0.37, 0.71))).level(0).y;
    const g = smoothstep(0.42, 0.82, n), s = U.speed.mul(float(1).add(U.gustiness.mul(g.mul(1.7).sub(0.45))));
    const turn = m.sub(0.5).mul(U.gustiness).mul(0.9), ca = cos(turn), sa = sin(turn);
    return vec3(d.x.mul(ca).sub(d.y.mul(sa)).mul(s), d.y.mul(ca).add(d.x.mul(sa)).mul(s), g);
  });
  function set(o) { Object.assign(k, o); }
  // dt is already scaled by motion (reduced motion slows the gusts as well as everything they push)
  function update(dt) {
    const a = k.windDir * Math.PI / 180;
    U.dir.value.set(Math.cos(a), Math.sin(a)); U.speed.value = k.windSpeed; U.gustiness.value = k.gustiness; U.gustSize.value = k.gustSize;
    t += dt; gustOffset += dt * k.gustSpeed * k.windSpeed; offset.x += U.dir.value.x * k.windSpeed * dt; offset.y += U.dir.value.y * k.windSpeed * dt;
    U.gustOffset.value = gustOffset; U.offset.value.copy(offset); U.time.value = t;
  }
  return { sample, node, set, update, U, knobs: k, get offset() { return offset; }, get time() { return t; } };
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
