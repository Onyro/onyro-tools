// snow.js: SNOW ON BUILDINGS AND WALLS. One snow for the whole page that every man-made material reads: the facade (roofs, sills, ledges, copes, chimney caps, the stone ledges of a rubble wall), the city's pavements, and any MeshStandardNodeMaterial passed through snowCoat (masonry walls, loose stones, kit parts). The amount is a uniform, so snow can fall and melt without a recompile. Snow settles where a real one does: thick on flat tops and shallow pitches, thinner and streaked down the fall line on steep ones, none past about 60 degrees; lingering in the laps of the courses as it thins; never under an eave (the AO); melted in a ring round every chimney (registerHeat: createBuildings registers each building's chimney tops), wet at its margins when it thaws. setSnow(o) o: 0..1 (how much lies) or { amount, melt (0 fresh.. 1 thawing: patchy, slushy, wet margins), ms (the ease, 1600 by default), instant } followWeather(W) the amount follows a createWeather's snow cover (W.s.cover, sdk/src/weather) each frame, the thaw its wetness; followWeather(null) stops. The higher of this and setSnow wins snowDial(key, amount) a recipe item's own dial (building.js `snow`): the page's snow is the highest of setSnow, the weather and every live dial; snowDial(key, 0) drops it snowOfWords(words) -> { amount, melt } | null: "in snow", "snowy", "a dusting of snow", "deep snow", "thawing", "slush", "hoar frost" (the words fit) snowForSeason(season, weather) -> { amount, melt } | null: winter alone lays none (bare trees, no snow) snowCoat(env, material, o) snow on a MeshStandardNodeMaterial's up-facing faces; idempotent (material.userData.snow); o.hold: how readily its tops hold snow (1) snowState(THREE, TSL) the uniforms { amount, melt, heat (16 vec4: chimney tops x, y, z, radius, world space) } the shaders read; snowOver(...) is the facade's own blend registerHeat(obj, list) / unregisterHeat(obj) / tickHeat(camera): heat sources in obj's frame (x, y, z, r flat); the nearest 16 to the camera go to the shader (createBuildings ticks it) Pure state on globalThis, so the SDK's copy and the app's mirror (web/recipes) share one snow.
const HEAT = 16;
const clamp01 = (x) => Math.max(0, Math.min(1, +x || 0));
const G = (globalThis.__lensCitySnow ??= { base: { amount: 0, melt: 0 }, cur: { amount: 0, melt: 0 }, from: null, to: null, t0: 0, ms: 0, dials: new Map(), follow: null, states: [], heat: new Map(), heatT: 0, raf: 0 });

/** the uniforms for this TSL (one set per three.js instance; every set gets the same values) */
export function snowState(THREE, TSL) {
  let s = G.states.find((q) => q.TSL === TSL); if (s) return s.U;
  const U = { amount: TSL.uniform(G.cur.amount), melt: TSL.uniform(G.cur.melt), heat: TSL.uniformArray(Array.from({ length: HEAT }, () => new THREE.Vector4(0, -1e5, 0, 0)), 'vec4') };
  G.states.push({ TSL, U }); return U;
}
const write = () => { for (const s of G.states) { s.U.amount.value = G.cur.amount; s.U.melt.value = G.cur.melt; } };
const target = () => {
  let a = G.base.amount, m = G.base.melt;
  for (const v of G.dials.values()) if (v.amount > a) { a = v.amount; m = v.melt ?? m; }
  const W = G.follow; if (W?.s) { const c = clamp01(W.s.cover); if (c > a) { a = c; m = clamp01((W.s.wet ?? 0) * 1.5 + (W.s.rain ?? 0)); } }
  return { amount: a, melt: m };
};
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function run() {
  const raf = globalThis.requestAnimationFrame?.bind(globalThis);
  const step = () => {
    G.raf = 0; const t = target(), now = performance.now();
    if (!G.to || Math.abs(G.to.amount - t.amount) > 1e-4 || Math.abs(G.to.melt - t.melt) > 1e-4) { G.from = { ...G.cur }; G.to = t; G.t0 = now; G.ms = G.follow ? 0 : G.ms; }
    const k = G.ms > 0 ? Math.min(1, (now - G.t0) / G.ms) : 1, e = k * k * (3 - 2 * k);
    G.cur = { amount: G.from.amount + (G.to.amount - G.from.amount) * e, melt: G.from.melt + (G.to.melt - G.from.melt) * e }; write();
    if ((k < 1 || G.follow) && raf) G.raf = raf(step);
  };
  if (!raf) { G.cur = target(); write(); return; }
  if (!G.raf) G.raf = raf(step);
}
const ease = (ms) => { G.ms = reduced() ? 0 : ms; G.to = null; run(); };

/** how much snow lies on the page's buildings and walls: a number or { amount, melt, ms, instant } */
export function setSnow(o = 0) {
  const q = typeof o === 'number' ? { amount: o } : o ?? {};
  G.base = { amount: clamp01(q.amount ?? G.base.amount), melt: clamp01(q.melt ?? (typeof o === 'number' ? 0 : G.base.melt)) };
  if (q.instant) { G.ms = 0; G.cur = target(); G.to = { ...G.cur }; write(); return G.cur; }
  ease(q.ms ?? 1600); return G.base;
}
/** a recipe item's own snow (a building preset "in snow"): the page shows the highest */
export function snowDial(key, amount, melt = 0) {
  const a = clamp01(amount); if (a > 0) G.dials.set(key, { amount: a, melt: clamp01(melt) }); else if (!G.dials.delete(key)) return; ease(1600);
}
/** follow a sdk/src/weather createWeather (its smoothed numbers W.s: cover is the snow lying, wet the thaw); null stops */
export function followWeather(W) { G.follow = W && W.s ? W : null; G.to = null; G.ms = 0; run(); }
/** what lies now (for tests and the UI) */
export function snowNow() { return { ...G.cur, target: target() }; }

// ---------------------------------------------------------------- the words and the season
const WORDS = [
  [/\b(deep|heavy|thick)\s+snow|\bsnowed[\s-]in\b|\bblizzard\b|\bsnowdrifts?\b|\bdrifts? of snow\b/, { amount: 1, melt: 0 }],
  [/\b(thaw|thawing|melting snow|slush|slushy|snowmelt)\b/, { amount: 0.45, melt: 0.85 }],
  [/\b(dusting|dusted|light snow|sprinkling|a little snow|first snow)\b/, { amount: 0.4, melt: 0 }],
  [/\b(hoar ?frost|frosty|rime|frosted)\b/, { amount: 0.18, melt: 0 }],
  [/\b(snow|snowy|snowing|snowfall|snowed|snow-covered|snowbound|in the snow)\b/, { amount: 0.85, melt: 0 }],
];
/** the snow the words ask for, or null */
export function snowOfWords(words = '') {
  const t = String(words ?? '').toLowerCase(); if (!t) return null;
  if (/\b(no|without|melted) snow\b|\bsnow-?free\b/.test(t)) return { amount: 0, melt: 0 };
  for (const [re, v] of WORDS) if (re.test(t)) return { ...v };
  return null;
}
/* the snow for a season name and a weather kind */
export function snowForSeason(season, weather) {
  const s = String(season ?? '').toLowerCase(), w = String(weather ?? '').toLowerCase();
  if (s === 'snow' || w === 'snow') return { amount: 0.85, melt: 0 };
  if (w === 'frost' || s === 'frost') return { amount: 0.18, melt: 0 };
  return null;
}

// ---------------------------------------------------------------- heat: chimney tops melt the snow round them
export function registerHeat(obj, list) { if (obj && list?.length >= 4) G.heat.set(obj, list); else if (obj) G.heat.delete(obj); G.heatT = 0; }
export function unregisterHeat(obj) { if (G.heat.delete(obj)) G.heatT = 0; }
/** the nearest HEAT sources to the camera into the uniforms; cheap and throttled (a quarter of a second), skipped while no snow lies */
export function tickHeat(camera, now = performance.now()) {
  if (G.cur.amount < 0.001 || !G.states.length || now - G.heatT < 250) return; G.heatT = now;
  const cp = camera?.position ?? { x: 0, y: 0, z: 0 }, all = [];
  for (const [obj, L] of G.heat) {
    if (!obj.parent) continue; const e = obj.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]);
    for (let i = 0; i + 3 < L.length; i += 4) { const x = L[i], y = L[i + 1], z = L[i + 2], wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14]; all.push([wx, wy, wz, L[i + 3] * s, (wx - cp.x) ** 2 + (wz - cp.z) ** 2]); }
  }
  all.sort((a, b) => a[4] - b[4]);
  for (const st of G.states) for (let i = 0; i < HEAT; i++) { const v = st.U.heat.array[i], q = all[i]; if (q) v.set(q[0], q[1], q[2], q[3]); else v.set(0, -1e5, 0, 0); }
}

// ---------------------------------------------------------------- the shaders
/** how much snow covers a face. c: { TSL, S (snowState), up (the face's world normal y), n (0..1 patch noise), lap (0..0.3 extra where snow lingers), heat (0..1), ao } */
function coverOf(c) {
  const { TSL, S, up, n, lap, heat, ao } = c, { float, clamp, mix, smoothstep } = TSL;
  const hold = smoothstep(0.48, 0.84, up), depth = S.amount.mul(hold).mul(float(1).sub(heat.mul(0.95))).mul(float(1).sub(S.melt.mul(0.4)));
  const k = clamp(depth.mul(1.35).sub(float(1).sub(n.add(lap)).mul(mix(float(0.55), float(0.95), S.melt))).mul(5), 0, 1);
  return ao ? k.mul(smoothstep(0.3, 0.7, ao)) : k;
}
const SNOW_ALB = [0.83, 0.85, 0.89];

/**
 * The facade's snow (facade.js calls it on its lit colour before the haze). c: { THREE, TSL, col (lit colour), Ng (geometry normal), N (the bumped wall normal, or Ng), P, ru, rv (the roof's
 * course coordinates), roof (1 on a pitched or flat roof face), sill (0..1 the painted sill's top), lit ((n, albedo) -> lit colour), vn2, aoK }. Returns the new colour (a node).
 */
export function snowOver(c) {
  const { THREE, TSL, col, Ng, N, P, ru, rv, roof, sill, lit, vn2, aoK } = c, { float, vec2, vec3, max, min, mix, abs, normalize, length, step, smoothstep, fract, If, Loop } = TSL;
  const S = snowState(THREE, TSL), out = vec3(col).toVar('snowCol');
  If(S.amount.greaterThan(0.002), () => {
    const nb = vn2(P.xz.mul(0.45).add(3.1)), nf = vn2(vec2(ru.mul(3.2), rv.mul(0.5)).add(7.7)), n = nb.mul(0.55).add(nf.mul(0.45)).toVar('snowN'), heat = float(0).toVar('snowHeat');
    // a chimney melts a ragged patch round its stack, reaching further down the slope (its meltwater runs down)
    Loop(HEAT, ({ i }) => { const h = S.heat.element(i), dy = h.y.sub(P.y), d = length(P.xz.sub(h.xz)).mul(mix(float(1), float(0.7), smoothstep(0.6, 2.6, dy))).add(nb.sub(0.5).mul(h.w.mul(1.4))); heat.assign(max(heat, smoothstep(h.w.mul(4.2), h.w.mul(1.9), d).mul(step(-0.45, dy)).mul(step(dy, 5.0)))); });
    const lap = smoothstep(0.35, 0.0, fract(rv.div(0.26))).mul(0.22).mul(roof).mul(smoothstep(0.999, 0.97, Ng.y));
    const top = coverOf({ TSL, S, up: Ng.y, n, lap, heat, ao: aoK });
    // the stone ledges of a rough wall (the bumped normal tilted up by a stone's top) and the painted sills catch a rim of their own once enough has fallen
    const rim = max(smoothstep(0.08, 0.32, N.y.sub(Ng.y)).mul(smoothstep(0.3, 0.62, n)), sill.mul(smoothstep(0.25, 0.5, n.add(0.2)))).mul(smoothstep(0.3, 0.75, S.amount).mul(0.8)).mul(float(1).sub(S.melt.mul(0.6))).mul(smoothstep(0.35, 0.05, abs(Ng.y)));
    const k = max(top, rim).toVar('snowK');
    const snowA = vec3(...SNOW_ALB).mul(float(0.92).add(nb.mul(0.06)).add(nf.mul(0.03))).mul(mix(float(1), float(0.82), S.melt.mul(smoothstep(0.9, 0.3, k))));
    // the snow's own surface: soft drifts (the broad noise) and, on a roof, the courses it lies over showing through as low ripples down the slope
    const nh = normalize(vec2(Ng.x, Ng.z).add(0.0001)), rip = TSL.sin(fract(rv.div(0.26)).mul(6.2832)).mul(nb.mul(0.05).add(0.015)).mul(roof).mul(smoothstep(0.999, 0.97, Ng.y));
    const Ns = normalize(mix(vec3(Ng.x.add(nb.sub(0.5).mul(0.3)).add(nf.sub(0.5).mul(0.1)).add(nh.x.mul(rip)), Ng.y, Ng.z.add(vn2(P.xz.mul(0.45).add(9.4)).sub(0.5).mul(0.3)).add(nh.y.mul(rip))), vec3(0, 1, 0), min(rim.mul(2), 1).mul(0.6)));
    // wet where it thaws: the margins of thin snow and the ring round a chimney darken the roof
    const margin = smoothstep(0.0, 0.25, k).mul(smoothstep(1.0, 0.45, k)).mul(S.melt).add(heat.mul(S.amount).mul(smoothstep(0.4, 0.8, Ng.y)).mul(0.6)).min(1);
    out.assign(mix(out.mul(float(1).sub(margin.mul(0.32))), lit(Ns, snowA), k));
  });
  return out;
}

/** snow on the city's ground (pavements, lawns, the ground plane, roads). c: { THREE, TSL, col (an albedo, or a lit colour when `lit` is given), P, up (normal y), vn2, lit, trodden (0..1: a road's
 *  slush, greyer and thinner) }. Returns the new colour */
export function snowGround(c) {
  const { THREE, TSL, col, P, up, vn2, lit, trodden = 0 } = c, { float, vec3, mix, If } = TSL, S = snowState(THREE, TSL), out = vec3(col).toVar('snowGnd');
  If(S.amount.greaterThan(0.002), () => {
    const n = vn2(P.xz.mul(0.35)).mul(0.6).add(vn2(P.xz.mul(2.1)).mul(0.4)), k = coverOf({ TSL, S, up, n, lap: float(0), heat: float(0), ao: null }).mul(1 - trodden * 0.45);
    const a = vec3(...SNOW_ALB).mul(mix(float(1), float(0.8), S.melt)).mul(1 - trodden * 0.22).mul(float(0.96).add(n.mul(0.04)));
    out.assign(mix(out, lit ? lit(vec3(0, 1, 0), a) : a, k));
  });
  return out;
}

/** snow on any MeshStandardNodeMaterial's tops (masonry walls, stones, kit parts): the colour, the roughness and the normal. env: { THREE, TSL }; o.hold scales how readily it holds snow */
export function snowCoat(env, mat, o = {}) {
  if (!mat || mat.userData?.snow || !mat.isNodeMaterial) return mat;
  const { THREE, TSL } = env, { float, vec3, vec4, mix, smoothstep, positionWorld, normalize } = TSL, S = snowState(THREE, TSL), nW = TSL.normalWorldGeometry ?? TSL.normalWorld, nV = TSL.normalViewGeometry ?? null;
  const P = positionWorld, n = TSL.mx_noise_float(P.mul(0.55).add(3.1)).mul(0.3).add(0.5).add(TSL.mx_noise_float(P.mul(2.7)).mul(0.2));
  const k = coverOf({ TSL, S, up: normalize(nW).y, n, lap: float(0), heat: float(0), ao: null }).mul(o.hold ?? 1).toVar('coatK');
  const c0 = mat.colorNode ?? TSL.materialColor, r0 = mat.roughnessNode ?? float(mat.roughness ?? 0.9), n0 = mat.normalNode;
  const snowA = vec3(...SNOW_ALB).mul(mix(float(1), float(0.84), S.melt));
  mat.colorNode = vec4(mix(c0.xyz, snowA, k), 1);
  mat.roughnessNode = mix(r0, float(0.72), k);
  if (n0 && nV) mat.normalNode = normalize(mix(n0, nV, smoothstep(0.2, 0.8, k)));
  mat.userData.snow = true; mat.needsUpdate = true;
  return mat;
}
