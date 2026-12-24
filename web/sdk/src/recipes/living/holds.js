// living/holds.js: WHAT HOLDS IT DOWN: the part every seabed recipe lacked, and the land needs too (roots at a tree's foot, a pot plant's skirt). Every hold reads ground(x, z) -> y (metres, the foot at 0), so on a slope its claws reach down the hill and shorten up it. For a shared copy on ground nobody knew at build time, gripShift leans the hold to the slope in the vertex stage, with no rebuild. hold(cx, K, foot) -> { h, r, place(i, n) } kinds: none | disc (a flared skirt) | claws (haptera: rows of forking root fingers) | crust (a lumpy mound: a colony's floor) | bulb (a foot buried in sand) | cirri (hooks) gripShift(p, normal, h) -> dy the shear that lays the first h metres of any body on a slope; gripNode(...) the same in TSL
import { TAU, cl, sm, norm, cross, sub, add, mul, lerp, tube, tipPath, stitch, noise3, rng } from './skin.js';
import { PART } from './contract.js';

export const HOLDS = ['none', 'disc', 'claws', 'crust', 'bulb', 'cirri'];
export const gripShift = (p, n, h) => { const w = 1 - sm(p[1] / Math.max(1e-6, h * 1.6)); return w <= 0 ? 0 : (-(n[0] * p[0] + n[2] * p[2]) / Math.max(0.35, n[1])) * w; };
/** the vertex-stage twin: p the local position node, n the ground's normal in the copy's frame (vec3 node), h the hold's height (float). Returns the local y to add */
export const gripNode = (TSL, p, n, h) => { const { smoothstep, max, float, dot } = TSL; return dot(n.xz, p.xz).negate().div(max(n.y, 0.35)).mul(float(1).sub(smoothstep(float(0), max(h.mul(1.6), 1e-6), p.y))); };

export function* hold(cx, K, foot) {
  const { bag, lod, R } = cx, H = K.size, ground = cx.ground ?? (() => 0), kind = K.hold, Rh = Math.max(K.holdSize * H, foot.r * 1.25), r0 = foot.r, lv = lod.level;
  const none = { h: 0, r: r0, place: null }; if (kind === 'none' || !(K.holdSize > 0)) return none;
  if (kind === 'bulb') {   /* a peduncle: the stalk goes on down into the sand and swells there */
    const n = 12, path = []; for (let i = 0; i <= n; i++) { const t = i / n; path.push({ p: [Math.sin(t * 2) * r0 * 0.3, r0 * 0.6 - t * Rh * 2.2, 0], r: r0 * (1 + 0.75 * Math.sin(Math.PI * cl(t * 1.12, 0, 1)) ** 1.5), cu: 0, fx: 0 }); }
    bag.begin(PART.holdfast, R(), cx.paintHold, 'tube'); tube(bag, tipPath(path, 'blunt'), { lod, start: 'cap', section: (th, t) => 1 + 0.05 * Math.cos(5 * th + t * 3) }); bag.end(); return { h: r0, r: r0, place: null, buried: true };
  }
  if (kind === 'disc' || kind === 'crust' || (kind === 'claws' && lv === 3)) {
    const crust = kind === 'crust', hh = crust ? Rh * K.holdRise : Math.min(Rh * 0.3, r0 * 0.7 + Rh * 0.1), M = Math.round(cl(lod.sides(Rh, crust ? 8 : [8, 8, 7, 5][lv]), crust ? 7 : 5, [64, 40, 18, crust ? 9 : 6][lv])), rows = [14, 9, 5, crust ? 3 : 1][lv], k = R() * 50, sink = Rh * 0.12 + r0 * 0.1, out = [];
    const edge = (a) => 1 + (noise3(Math.cos(a) * 1.4 + 3, Math.sin(a) * 1.4 + 3, k, 5) - 0.5) * (crust ? 0.75 : 0.55) + (noise3(Math.cos(a) * 4 + 5, Math.sin(a) * 4 + 5, k, 6) - 0.5) * 0.35;
    const lump = (x, z) => crust ? (noise3(x / Rh * 2.2 + 9, z / Rh * 2.2 + 9, k, 7) - 0.45) * 0.75 + (noise3(x / Rh * 6 + 9, z / Rh * 6 + 9, k, 8) - 0.5) * 0.3 : 0;
    /* height over the ground at a share u of the radius: a crust is a dome that ends in a thick edge, a disc sweeps up the stipe */
    const topAt = (a, u) => { const rr = crust ? u * Rh * edge(a) : lerp(r0 * 0.72, Rh * edge(a), u ** 1.05), x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = crust ? hh * Math.sqrt(Math.max(0, 1 - u ** 2.6)) * (0.75 + lump(x, z)) + 0.02 * Rh : hh * Math.max(0, 1 - u) ** 2.4 + 0.05 * Rh * Math.max(0, 1 - u); return [x, ground(x, z) + Math.max(y, 0.004 * Rh) - (u >= 1 ? sink : 0), z]; };
    bag.begin(PART.holdfast, R(), cx.paintHold, 'tube'); const topC = bag.v(crust ? topAt(0, 0) : [0, hh + ground(0, 0), 0], 0.5, 0, crust ? 0.6 : 0.4, hh, 0);
    for (let i = 0; i <= rows + 1; i++) { const u = i > rows ? 1.0001 : crust ? 0.12 + 0.86 * (i / rows) : i / rows * 0.985, ids = []; for (let j = 0; j < M; j++) { const a = (TAU * j) / M, p = topAt(a, u); const cu = Math.max(0, 1 - u); ids.push(bag.v(p, 1 - Math.abs((2 * j) / M - 1), u * Rh, crust ? 0.3 + 0.4 * cu : 0.35 * cu, Math.max(0.05 * Rh, p[1] - ground(p[0], p[2])), 0)); } out.push(ids); }
    for (let j = 0; j < M; j++) bag.tri(out[0][j], topC, out[0][(j + 1) % M]); for (let i = 0; i + 1 < out.length; i++) stitch(bag, out[i], out[i + 1]);
    const low = bag.v([0, ground(0, 0) - sink * 1.2, 0], 0.5, 0, 0, Rh * 0.1, 0), L = out[out.length - 1]; for (let j = 0; j < M; j++) bag.tri(L[(j + 1) % M], low, L[j]); bag.end(); yield;
    const place = (i, n, S) => { const u = Math.sqrt((i + 0.35 + 0.3 * S()) / n) * 0.86, a = i * 2.39996 + S.s() * 0.35, p = topAt(a, u), e = 0.02, q = topAt(a, Math.min(0.97, u + e)), s = topAt(a + 0.06, u), N = norm(cross(sub(s, p), sub(q, p))), nn = N[1] < 0 ? mul(N, -1) : N; return { role: 'surface', p, n: norm(add(nn, [0, 0.7, 0])), t: [Math.cos(a), 0, Math.sin(a)], r: Rh * 0.1, fx: 0, cu: 0, edge: u }; };
    return { h: hh, r: Rh, place: crust ? place : null };
  }
  if (kind === 'cirri') {   /* a feather star's hooks: out from under the body and down until they close on what it stands on */
    const n = Math.max(3, lv === 3 ? 4 : Math.round(14 * (lv === 2 ? 0.6 : 1))), y0 = foot.r * 0.25 + (cx.lift ?? 0);
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + R.s() * 0.2, o = [Math.cos(a), 0, Math.sin(a)], L = Rh * R.v(0.25), path = [], g = ground(o[0] * L * 0.75, o[2] * L * 0.75); for (let k = 0; k <= 14; k++) { const t = k / 14, x = L * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62) * 0.82, y = y0 + L * 0.16 * Math.sin(t * Math.PI) - (y0 - g + 0.03 * L) * t ** 1.8; path.push({ p: [o[0] * (r0 * 0.4 + x), y, o[2] * (r0 * 0.4 + x)], r: r0 * 0.17 * (1 - 0.6 * t), cu: t * 0.5, fx: 0 }); }
      bag.begin(PART.holdfast, R(), cx.paintHold, 'tube'); tube(bag, tipPath(path, 'point'), { lod, sides: [7, 5, 3, 3][lv], section: lv < 2 ? (th, t) => 1 + 0.18 * Math.sin(t * 60) : null, maxStep: lv === 0 ? L / 26 : Infinity }); bag.end(); if (cx.due?.()) yield; }
    return { h: y0, r: Rh, place: null };
  }
  /* claws: haptera. They leave the stipe in tiers, the upper ones longer, arch out, come down to the ground and run along it, forking once or twice; the last thickness goes under */
  const hh = Math.min(Rh * 0.7, r0 * 2.2 + Rh * 0.3), n = [16, 14, 9][lv], minR = lod.tol * 0.4;
  const claw = (from, a, r, len, fork, y0) => {
    const RR = rng(Math.floor(R() * 1e9)), N = 18, path = []; let ang = a, x = from[0], z = from[2], y = from[1]; const h = len / N, kk = RR() * 30, flo = fork ? 0.0 : 0.3;
    for (let k = 0; k <= N; k++) { const t = k / N, rr = r * (1 - 0.62 * t); path.push({ p: [x, y, z], r: rr, cu: 0.1 + 0.35 * t, fx: 0 }); ang += (noise3(kk + t * 5, 2, 1, 3) - 0.5) * 0.55; const dx = Math.cos(ang) * h, dz = Math.sin(ang) * h; x += dx; z += dz; const g = ground(x, z) + rr * (0.45 - 1.5 * sm((t - 0.72) / 0.28)) + rr * 0.8 * (noise3(kk + t * 7, 5, 2, 4) - 0.5); y = t < flo ? lerp(y0, g, sm(t / flo) ** 1.4) : g; if (t < flo) y = Math.max(y, g); }
    bag.begin(PART.holdfast, R(), cx.paintHold, 'tube'); tube(bag, tipPath(path, 'blunt'), { lod, section: lv === 0 ? (th, t) => 1 + 0.16 * (noise3(Math.cos(th) + 2, Math.sin(th) + 2, t * 14 + kk, 9) - 0.5) : null }); bag.end();
    if (fork < [2, 2, 1][lv]) for (const s of [-1, 1]) { if (fork && RR() < 0.35) continue; const i = 7 + Math.floor(RR() * 6), q = path[i]; if (q.r * 0.7 < minR) continue; claw(q.p, ang * 0.3 + a * 0.7 + s * (0.45 + 0.4 * RR()), q.r * 0.8, len * (0.42 + 0.25 * RR()), fork + 1, q.p[1]); }
  };
  for (let i = 0; i < n; i++) { const tier = i / n, a = i * 2.39996 + R.s() * 0.25, y0 = lerp(0.1, hh * 0.75, tier), o = [Math.cos(a), 0, Math.sin(a)]; claw([o[0] * r0 * 0.55, y0, o[2] * r0 * 0.55], a, r0 * lerp(0.42, 0.3, tier) * R.v(0.15) * (n < 10 ? 1.25 : 1), Rh * lerp(0.62, 1, tier) * R.v(0.2), 0, y0); if (cx.due?.()) yield; }
  return { h: hh, r: Rh, place: null };
}

/** a float: a gas bladder on a short neck, its foot at the socket (kelp, sargassum berries, wrack blisters with squash) */
export function float(cx, sock, o) {
  const { bag, lod } = cx, r = o.r, neck = o.neck ?? 0.4, L = r * (o.long ?? 1.25), T = norm(sock.n), n = 14, path = []; for (let i = 0; i <= n; i++) { const t = i / n, x = -Math.cos(Math.PI * t); path.push({ p: add(sock.p, mul(T, r * neck * 2 * Math.min(1, t * 2) * 0.5 + (x + 1) * L * 0.96 + (neck ? r * neck : -L))), r: Math.max(r * Math.sin(Math.PI * t) ** 0.85, r * (t < 0.5 ? 0.13 : 0.07)), cu: 0.5 + 0.5 * t, fx: sock.fx }); }
  if (neck) path.unshift({ p: sub(sock.p, mul(T, r * 0.1)), r: r * 0.16, cu: 0.3, fx: sock.fx }); bag.begin(PART.float, cx.R(), o.paint ?? cx.paintFloat ?? cx.paint, 'tube'); tube(bag, path, { lod, sides: lod.sides(r, [8, 6, 4, 3][lod.level], 20), flat: o.squash ?? 1, side0: sock.side ?? null }); bag.end();
}
