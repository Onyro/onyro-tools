// local-lights.js. THE SCENE'S LOCAL LIGHTS: one list every light path reads, so a lamp lights the live view, the bounce light and the traced photo alike. Kinds: point, spot (a cone with a soft edge), rect and disc (area lights, one-sided: a window, a softbox, a ceiling panel). Power in lumens, colour in kelvin. const R = localLights() the page's one registry (globalThis.__localLights) const h = R.add({ kind, position, direction, uAxis, size, radius, lumens, kelvin | colour, level, inner, outer, range, soft, box, name, owner }) h.set({... }) h.remove() R.version (bumps on every change), R.enabled / R.setEnabled(b) (the page switch: every local light off at once), R.list(), R.onChange(fn) R.pack(max, eye) -> { data: Float32Array(4 + 28 x max), n } the uniform block the WGSL below reads (the max brightest at the eye when there are more) installLocalLights({ THREE, TSL, renderer }) -> the shared light set (many-lights.js) with the registry mirrored into it (the live view) Units: a light's intensity in candela (lumens over its solid angle: 4 pi a point, the cone its soft edge covers a spot (spotSolidAngle), pi a one-sided area light) times SCENE_PER_LUX, so its irradiance at d metres is I / d^2 in the scene's own light units (the sun's intensity is a few units; a 650 lm downlight lights the floor 3 m under it with about 0.2). The live view, the light cache and the tracer evaluate one formula (evalCPU below is its reference; local-lights-test.mjs): a point or spot at the light, an area light from its point nearest the surface (the representative point) with d^2 + area / pi in the denominator, so it is exactly pi x its radiance on its face and a point far away; spots fade between the inner and outer cone; everything windowed to 0 at the range. ROOM BOXES: a light may carry a box (a room's volume, turned by a yaw), and lights nothing outside it, so a lamp never shines through the walls in the live view (which has no lamp shadows); the bounce light and the traced photo keep the same box so the three agree.

export const SCENE_PER_LUX = 1e-3;
export const LMAX = 64, ROWS = 7, KIND = { point: 0, spot: 1, rect: 2, disc: 3 };
const PI = Math.PI, LUMW = [0.2126, 0.7152, 0.0722];

/** black body to linear rgb, luminance 1 (Tanner Helland's fit, then sRGB to linear) */
export function kelvinRGB(K = 2700) {
  const t = Math.max(10, Math.min(400, K / 100)); let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  const lin = (v) => { const c = Math.min(1, Math.max(0, v / 255)); return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const c = [lin(r), lin(g), lin(b)], l = c[0] * LUMW[0] + c[1] * LUMW[1] + c[2] * LUMW[2]; return c.map((v) => v / Math.max(1e-6, l));
}
const norm = (v, d) => { const a = v ?? d, l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** the full definition with its defaults (what a save keeps is the def itself) */
export function resolve(def = {}) {
  const kind = KIND[def.kind] != null ? def.kind : 'point', d = { kind, position: [...(def.position ?? [0, 2, 0])], lumens: Math.max(0, +(def.lumens ?? 800)), level: Math.max(0, +(def.level ?? 1)),
    kelvin: +(def.kelvin ?? 2700), colour: def.colour ?? null, inner: +(def.inner ?? 30), outer: +(def.outer ?? 60), soft: +(def.soft ?? 0.1), name: def.name ?? '', owner: def.owner ?? '' };
  d.direction = norm(def.direction, [0, -1, 0]);
  let u = def.uAxis ? norm(def.uAxis) : (Math.abs(d.direction[1]) > 0.9 ? [1, 0, 0] : norm(cross([0, 1, 0], d.direction)));
  const ud = dot(u, d.direction); u = [u[0] - d.direction[0] * ud, u[1] - d.direction[1] * ud, u[2] - d.direction[2] * ud];
  if (Math.hypot(u[0], u[1], u[2]) < 1e-3) u = Math.abs(d.direction[0]) < 0.9 ? cross(d.direction, [1, 0, 0]) : cross(d.direction, [0, 0, 1]);
  d.uAxis = norm(u); d.size = def.size ? [Math.max(0.01, +def.size[0]), Math.max(0.01, +def.size[1])] : [1, 1]; d.radius = Math.max(0.01, +(def.radius ?? 0.5));
  d.outer = Math.min(170, Math.max(2, d.outer)); d.inner = Math.min(d.outer - 0.5, Math.max(0, d.inner));
  d.box = def.box && def.box.half ? { centre: [...def.box.centre], half: [...def.box.half], yaw: +(def.box.yaw ?? 0) } : null;
  d.range = def.range ?? null; return d;
}
/** candela (x the dimmer) and the colour: rgb in scene units at 1 m */
/*
 * a spot's solid angle is the one its own falloff covers. The cone fades by a smoothstep in cos between the inner and the outer cone, whose mean is a half, so the
 * light covers 2 pi (1 - (cos inner/2 + cos outer/2) / 2) exactly; the old outer cone alone spread the lumens over 1.6 x that (a 26/52 downlight: 0.636 sr against 0.398), every spot
 * 1.6 to 2 x dimmer than its fitting's lumens. The floor (0.05 sr, a 15 degree beam) keeps a pin spot finite
 */
/* ?lampgi=0: the old spot (lumens over the outer cone) and the old room lamps (lamps.js: downlights at half, their inner cone widened) */
export const LAMP_GI_OLD = typeof location !== 'undefined' && /[?&]lampgi=0(&|$)/.test(location.search ?? '');
export function spotSolidAngle(inner, outer) { if (LAMP_GI_OLD) return Math.max(0.35, 2 * PI * (1 - Math.cos((outer / 2) * PI / 180))); const ci = Math.cos((inner / 2) * PI / 180), co = Math.cos((outer / 2) * PI / 180); return Math.max(0.05, 2 * PI * (1 - (ci + co) / 2)); }
export function intensityOf(d) {
  const sa = d.kind === 'point' ? 4 * PI : d.kind === 'spot' ? spotSolidAngle(d.inner, d.outer) : PI;
  const cd = d.lumens / sa * d.level, c = d.colour ? (Array.isArray(d.colour) ? d.colour : null) : kelvinRGB(d.kelvin), col = c ?? kelvinRGB(d.kelvin), I = cd * SCENE_PER_LUX;
  return [col[0] * I, col[1] * I, col[2] * I];
}
export const areaOf = (d) => d.kind === 'disc' ? PI * d.radius * d.radius : d.kind === 'rect' ? d.size[0] * d.size[1] : 0;
/** the distance at which its light falls to 0.002 (a twentieth of a dim room), 1.5 to 24 m, or its own */
export function rangeOf(d, I = intensityOf(d)) {
  if (d.range) return Math.max(0.2, +d.range); const l = I[0] * LUMW[0] + I[1] * LUMW[1] + I[2] * LUMW[2];
  return Math.max(1.5, Math.min(24, Math.sqrt(l / 0.002) + Math.sqrt(areaOf(d))));
}
/** the 7 vec4 record (world space): pos+range, rgb+kind, dir+cos outer, u+cos inner, half u, half v, box on, soft, box centre+sin yaw, box half+cos yaw */
export function record(def, out = new Float32Array(ROWS * 4), at = 0) {
  const d = def.kind && def.direction && def.uAxis && def.level != null && def.size ? def : resolve(def), I = intensityOf(d), r = rangeOf(d, I), dd = d.direction, u = d.uAxis, b = d.box;
  const hu = d.kind === 'disc' ? d.radius : d.size[0] / 2, hv = d.kind === 'disc' ? d.radius : d.size[1] / 2;
  out.set([d.position[0], d.position[1], d.position[2], r, I[0], I[1], I[2], KIND[d.kind], dd[0], dd[1], dd[2], Math.cos((d.outer / 2) * PI / 180), u[0], u[1], u[2], Math.cos((d.inner / 2) * PI / 180),
    hu, hv, b ? 1 : 0, d.soft, b ? b.centre[0] : 0, b ? b.centre[1] : 0, b ? b.centre[2] : 0, b ? Math.sin(b.yaw) : 0, b ? b.half[0] : 0, b ? b.half[1] : 0, b ? b.half[2] : 0, b ? Math.cos(b.yaw) : 1], at);
  return out;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };
/** the reference: irradiance (rgb) at p with normal n (n null: no cosine, as the live view hands N.L to three), unshadowed; and the point it comes from */
export function evalCPU(rec, p, n = null, o = 0) {
  const R = (k) => rec[o + k], kind = R(7), area = kind > 1.5, disc = kind > 2.5, pos = [R(0), R(1), R(2)], dir = [R(8), R(9), R(10)], u = [R(12), R(13), R(14)], v = cross(dir, u);
  const q = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]], dc2 = dot(q, q), rr = R(3); if (dc2 >= rr * rr) return { E: [0, 0, 0], lp: pos };
  let lp = pos; if (area) { let cu = dot(q, u), cv = dot(q, v); if (disc) { const l = Math.hypot(cu, cv), s = Math.min(1, R(16) / Math.max(l, 1e-6)); cu *= s; cv *= s; } else { cu = Math.max(-R(16), Math.min(R(16), cu)); cv = Math.max(-R(17), Math.min(R(17), cv)); } lp = [pos[0] + u[0] * cu + v[0] * cv, pos[1] + u[1] * cu + v[1] * cv, pos[2] + u[2] * cu + v[2] * cv]; }
  const lv = [lp[0] - p[0], lp[1] - p[1], lp[2] - p[2]], d2 = Math.max(dot(lv, lv), 1e-8), il = 1 / Math.sqrt(d2), wi = lv.map((x) => x * il);
  const ar = disc ? PI * R(16) * R(16) : 4 * R(16) * R(17), soft2 = R(19) * R(19) + (area ? ar / PI : 0), cone = -dot(wi, dir);
  const spot = kind > 0.5 && kind < 1.5 ? smooth(R(11), R(15), cone) : 1, front = area ? Math.max(cone, 0) : 1, w = Math.max(0, 1 - (dc2 / (rr * rr)) ** 2), win = w * w;
  let box = 1; if (R(18) > 0.5) { const wx = p[0] - R(20), wy = p[1] - R(21), wz = p[2] - R(22), sy = R(23), cy = R(27), lx = wx * cy - wz * sy, lz = wx * sy + wz * cy; box = (1 - smooth(R(24), R(24) + 0.15, Math.abs(lx))) * (1 - smooth(R(25), R(25) + 0.15, Math.abs(wy))) * (1 - smooth(R(26), R(26) + 0.15, Math.abs(lz))); }
  const cs = n ? Math.max(0, dot(n, wi)) : 1, k = win * spot * front * box * cs / (d2 + soft2);
  return { E: [R(4) * k, R(5) * k, R(6) * k], lp, wi };
}

/** the page's one registry */
export function localLights() {
  const G = globalThis; if (G.__localLights) return G.__localLights;
  const items = new Map(), subs = new Set(); let id = 0, sets = [];
  const R = {
    version: 1, enabled: true, items,
    add(def = {}) {
      const k = ++id, it = { id: k, def: resolve(def), rec: null, slot: new Map() }; it.rec = record(it.def); items.set(k, it); changed(it);
      return { id: k, get def() { return it.def; }, set: (p) => { if (!items.has(k)) return; it.def = resolve({ ...it.def, ...p, box: 'box' in p ? p.box : it.def.box, direction: p.direction ?? it.def.direction, uAxis: p.uAxis ?? (p.direction ? null : it.def.uAxis) }); it.rec = record(it.def, it.rec); changed(it); }, remove: () => R.remove(k) };
    },
    remove(k) { const it = items.get(k); if (!it) return; items.delete(k); for (const [S, s] of it.slot) S.remove(s); it.slot.clear(); bump(); },
    list: () => [...items.values()].map((it) => ({ id: it.id, ...it.def })),
    get count() { return items.size; },
    setEnabled(b) { b = !!b; if (b === R.enabled) return; R.enabled = b; for (const it of items.values()) mirror(it); bump(); },
    /* a lamp that a real shadow light stands in for is left out of the clustered set (the registry, the bounce light and the traced photo still hold it); no version bump */
    setMuted(k, b) { const it = items.get(k); if (!it || !!it.muted === !!b) return; it.muted = !!b; mirror(it); },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
    /** the uniform block: a head (count) and LMAX records, the brightest at the eye first when there are more */
    pack(max = LMAX, eye = null) {
      const data = new Float32Array(4 + ROWS * 4 * max); if (!R.enabled) return { data, n: 0 };
      let list = [...items.values()].filter((it) => it.def.level > 0 && it.def.lumens > 0);
      /*
 * ranked by the light each gives the room, its lumens x its dimmer over 1 + d^2. By candela a
 * point (its lumens over 4 pi) ranked a third of a spot of the same lumens and a tenth of a narrow one, so 9 of 73 lamps dropped were the fire and the lamps, never a downlight
 */
      if (list.length > max && eye) { const sc = (it) => { const r = it.rec, d2 = (r[0] - eye[0]) ** 2 + (r[1] - eye[1]) ** 2 + (r[2] - eye[2]) ** 2; return it.def.lumens * it.def.level / (1 + d2); }; list.sort((a, b) => sc(b) - sc(a)); }
      list = list.slice(0, max); list.forEach((it, i) => data.set(it.rec, 4 + i * ROWS * 4)); data[0] = list.length; return { data, n: list.length };
    },
    /** a light set (many-lights.js) mirrors the registry: the live view */
    bind(S) { if (sets.includes(S)) return; sets.push(S); for (const it of items.values()) mirror(it, S); },
  };
  function mirror(it, only = null) {
    for (const S of only ? [only] : sets) { const on = R.enabled && !it.muted && it.def.level > 0 && it.def.lumens > 0, s = it.slot.get(S);
      if (!on) { if (s != null) { S.remove(s); it.slot.delete(S); } continue; }
      if (s == null) it.slot.set(S, S.addRecord(it.rec)); else S.setRecord(s, it.rec); }
  }
  function bump() { R.version++; for (const f of subs) { try { f(R); } catch (e) { console.warn('[local-lights]', e); } } try { G.__speed?.onDemand?.wake?.(600); } catch { /* no on-demand */ } }
  function changed(it) { mirror(it); bump(); }
  G.__localLights = R; return R;
}

/** the live view: the shared light set (many-lights.js sharedLightSet) with the registry in it */
/*
 * make the two lamp-shadow spots idle at load in a villa scene (see installLocalLights); ON by default, with the lamp pass's pipelines built during the
 * load (local-light-shadows.js prewarm); ?lampshadowpre=0 turns it off, ?lampshadowpre=1 on
 */
export const LAMP_PREPARE = typeof location === 'undefined' || !/[?&]lampshadowpre=0(&|$)/.test(location.search ?? '');
export async function installLocalLights({ THREE, TSL, renderer, knobs = null, scene = null, camera = null, lampShadows = false }) {
  const ML = await import('./many-lights.js'); const S = ML.sharedLightSet({ THREE, TSL, renderer }, knobs ? { knobs } : {}); S.install(); const R = localLights(); R.bind(S);
  /* the one or two lamps nearest the view cast soft shadows (local-light-shadows.js); R.shadows.setEnabled(false) is the switch */
  /* the shadow lights are made only when Lamp shadows is switched on, never at load (two castShadow SpotLights in the scene recompile every material on a cold load; the PC's GPU process reset on test-villa) */
  if (scene && camera && !R.shadows) { let real = null, want = false; const make = async () => { if (real) return real; const SH = await import('./local-light-shadows.js'); real = SH.createLampShadows({ THREE, scene, registry: R, Spot: THREE.SpotLightNode && TSL ? SH.makeBoxedSpot({ THREE, TSL }) : null }); real.setEnabled?.(false); return real; };
    /* switched on through SH.warmLampShadows (the ~60 new pipelines built in the background under a still of the last frame, not in one 750 ms frame); R.shadows.warm the last warm-up's numbers */
    /* the warm-up is OFF by default (R.shadows.warmUp = true turns it on). Under its still the background build froze worse than the plain switch-on: */
    let warming = null; const turnOn = async () => { const L = await make(); if (!want || L.enabled) return; if (warming) return warming; if (!R.shadows.warmUp) { L.setEnabled(want); R.shadows.warm = { ended: 'plain' }; return; } const SH = await import('./local-light-shadows.js');
      warming =SH.warmLampShadows({ renderer, camera, LS: L, enable: () => L.setEnabled(want) }).then((w) => { R.shadows.warm = w; return w; }, () => { L.setEnabled(want); return null; }).finally(() => { warming = null; }); return warming; };
    R.shadows = { warm: null, warmUp: false, get stats() { return real?.stats ?? null; }, warmReady() { return real?.warmReady?.() ?? true; } /* the lamp pass has drawn the casters as they are now (local-light-shadows.js warmReady) */, setEnabled(b) { want = !!b; if (want) turnOn(); else real?.setEnabled?.(false); }, get enabled() { return want; }, tick(c) { real?.tick(c); } }; S.onFrame((dt, cam) => { if (!cam || cam === camera) R.shadows.tick(camera); });
    /*
 * CUT THE PIPELINES, not hide the build. A page that will want Lamp shadows (a villa whose lampShadows knob is not false: web/build.js) makes the two
 * casting spots HERE, before anything compiles, idle (intensity 0, no shadow map drawn: createLampShadows prepare()). Every material compiles once with them in its light key, so the
 * switch-on after the settle changes no key and builds no lit-material variants.
 * Measured (r8-a, r8-b, View 9): 0 pipelines at switch-on, 19-22 at the first camera move (r8-b: 5 ShadowMaterial, 17 named after the furniture and plant materials, most likely the lamp shadow pass's own variants for the casters, which the sun cascades never drew), that move 500-534 ms (was 851),
 * the settle no slower (41 s). Not under 300 ms, so it stayed OFF by default until the shadow pass's pipelines were cut too.
 * r9-diag showed those were the lamp shadow pass's own caster pipelines (its material keys are not the cascades'), built in the first frame the lamps drew; the
 * prepared pair now draws one wide idle lamp map during the load (createLampShadows prewarm), so they are built with the load's own, and the prepare is ON by default (?lampshadowpre=0 off)
 */
    if (lampShadows && (LAMP_PREPARE || (typeof location !== 'undefined' && /[?&]lampshadowpre=1(&|$)/.test(location.search)))) { const L = await make(); L.prepare?.(); R.shadows.prepared = true; } }
  return S;
}
