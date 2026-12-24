// Timber: weathered oak the way a field has it, one engine for every post, rail, bar and pole of the family. squarish, the arrises rounded by weather, split along the grain (a check opening from the top, a shake or two down a face), the top cut at a slant or a shallow peak and worn soft, leaning a little, rotted narrow at the ground. The old post was a round tube with rings of grain wrapped round it. timber(b, o) a member standing on its bottom centre, y up: a rounded rectangle (or a round pole) section, tapered, bowed, twisted a little, fluted by the grain, its top cut (flat, bevel, peak, point, ragged) and softened, with REAL splits: V-grooves carved in the skin (an end check that opens at the top and dies down the face, a shake that lives mid-post), the groove's faces labelled `shake` so the material draws them dark. The end grain is the cap (material axis up: rings). post(b, o) a post in the ground: placed on c, yawed, leaning along and across, sunk `sink` m below c member(b, a, c, o) the same engine from point a to point c (a rail, a bar, a brace) iron: nail, bolt, strapHinge, pintle, catch. Roles: FP.post is wood with the grain UP (a post, a pole), FP.railx and FP.railz wood with the grain along world x or z (a rail takes the nearer: railOf(yaw)), FP.shake the dark of a split; iron is FP.frame. Pure JavaScript (the Part kit), no three.js.
import { T, TAU, lerp, clamp, FP, noise2, rngOf, hash32 } from './kit.js';

const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
/** the rail role whose grain runs nearer a member's direction: dx, dz the member's direction in the Part's own x and z (a yaw: [cos, -sin]) */
export const railOf = (dx, dz) => (Math.abs(dx) >= Math.abs(dz) ? FP.railx : FP.railz);

// ---------------------------------------------------------------- the section: a rounded rectangle (or a circle), as points with normals, sampled by arc length
export function outlineOf(a, c, r, cs) {
  r = Math.min(r, a - 1e-4, c - 1e-4); const P = [];
  for (const [cx, cz, a0] of [[a - r, c - r, 0], [-a + r, c - r, Math.PI / 2], [-a + r, -c + r, Math.PI], [a - r, -c + r, Math.PI * 1.5]]) for (let k = 0; k <= cs; k++) { const t = a0 + (Math.PI / 2) * k / cs; P.push({ x: cx + Math.cos(t) * r, z: cz + Math.sin(t) * r, nx: Math.cos(t), nz: Math.sin(t) }); }
  const Q = []; for (const p of P) { const q = Q[Q.length - 1]; if (!q || Math.hypot(p.x - q.x, p.z - q.z) > 1e-5) Q.push(p); } if (Q.length > 1 && Math.hypot(Q[0].x - Q[Q.length - 1].x, Q[0].z - Q[Q.length - 1].z) < 1e-5) Q.pop();
  const cum = [0]; for (let i = 1; i <= Q.length; i++) { const p = Q[i - 1], q = Q[i % Q.length]; cum.push(cum[i - 1] + Math.hypot(q.x - p.x, q.z - p.z)); }
  const len = cum[Q.length];
  const at = (s0) => { const s = ((s0 % len) + len) % len; let i = 0; while (i < Q.length - 1 && cum[i + 1] <= s) i++; const p = Q[i], q = Q[(i + 1) % Q.length], f = (s - cum[i]) / ((cum[i + 1] - cum[i]) || 1e-9), nx = lerp(p.nx, q.nx, f), nz = lerp(p.nz, q.nz, f), l = Math.hypot(nx, nz) || 1;
    return { x: lerp(p.x, q.x, f), z: lerp(p.z, q.z, f), nx: nx / l, nz: nz / l, flat: Math.hypot(p.nx - q.nx, p.nz - q.nz) < 1e-3 }; };
  return { Q, cum, len, at };
}

// ---------------------------------------------------------------- the top: how a post's head was cut and what weather did to it
/** a top cut: kind 'flat' | 'bevel' (one slope) | 'peak' (two, shallow) | 'point' (four) | 'ragged' (broken or chewed); the slopes are rise over run; `soft` the weather-worn edge (0 sharp .. 0.2) */
export function topCut(kind, rng, o = {}) {
  const sg = rng() < 0.5 ? -1 : 1, age = o.age ?? 0.5, soft = clamp(0.06 + 0.12 * age + 0.03 * rng(), 0, 0.22);
  switch (kind) {
    case 'bevel': return { kind, tx: sg * (0.22 + 0.3 * rng()), tz: (rng() - 0.5) * 0.06, pkx: 0, pkz: 0, rag: 0.0, soft, dish: 0.004 };
    case 'peak': return { kind, tx: (rng() - 0.5) * 0.06, tz: 0, pkx: 0.12 + 0.16 * rng(), pkz: 0, rag: 0.006, soft, dish: 0 };
    case 'point': return { kind, tx: 0, tz: 0, pkx: 0.55 + 0.3 * rng(), pkz: 0.55 + 0.3 * rng(), rag: 0.006, soft: soft * 0.8, dish: 0 };
    case 'ragged': return { kind, tx: sg * (0.05 + 0.2 * rng()), tz: (rng() - 0.5) * 0.3, pkx: 0, pkz: 0, rag: 0.05 + 0.04 * rng(), soft: soft * 0.6, dish: 0.012 };
    default: return { kind: 'flat', tx: (rng() - 0.5) * 0.08, tz: (rng() - 0.5) * 0.08, pkx: 0, pkz: 0, rag: 0.004, soft, dish: 0.012 + 0.01 * age };
  }
}
/** splits for a member: n end checks (open at the top, dying down the face) and m shakes (a lens of a crack mid-length); { s, hw, depth, y0, len, top } with s an arc length found on a face */
export function splitsOf(rng, ol, { L, n = 2, m = 2, depth = 0.014, round = false, scale = 1 }) {
  const out = [], pick = () => { for (let k = 0; k < 8; k++) { const s = rng() * ol.len, p = ol.at(s); if (round || p.flat) return s; } return rng() * ol.len; };
  const clear = (c, list) => list.every((q) => { const d = Math.abs(q.s - c.s), dd = Math.min(d, ol.len - d); return dd > q.hw + c.hw + 0.006; }), keep = (c) => { if (clear(c, out)) out.push(c); };
  for (let i = 0; i < n; i++) keep({ s: pick(), hw: (0.0027 + 0.004 * rng()) * Math.sqrt(scale), depth: depth * (0.6 + 0.8 * rng()), y0: 0, len: Math.min(L * 0.5, (0.18 + 0.4 * rng()) * scale), top: true, ph: rng() * 9 });
  for (let i = 0; i < m; i++) { const len = Math.min(L * 0.5, (0.25 + 0.55 * rng()) * scale); keep({ s: pick(), hw: (0.002 + 0.003 * rng()) * Math.sqrt(scale), depth: depth * (0.4 + 0.5 * rng()), y0: (0.18 + 0.5 * rng()) * Math.max(0.1, L - len - 0.3), len, top: false, ph: rng() * 9 }); }
  return out;
}

// ---------------------------------------------------------------- the engine
/**
 * A timber member on its bottom centre, y up, L long. o: { L, w, d (the section, x and z), w1, d1 (at the top: a taper), round (the arris radius; w / 2 gives a round pole), cs (segments a corner), part, shake,
 * top (a topCut), cap (draw the bottom end too: a rail), seed, age, lod, bow [x, z] (metres, mid-length), twist (radians over the length), flute (grain relief, m), splits [from splitsOf], rot (the narrowing at y = rotAt) }
 */
export function timber(b, o) {
  const { L, w, d, round = 0.012, part = FP.post, shake = FP.shake, seed = 1, age = 0.5, lod = 0, bow = [0, 0], twist = 0, flute = 0.007, cap = false, rot = 0, rotAt = 0.3 } = o, w1 = o.w1 ?? w, d1 = o.d1 ?? d, rng = rngOf(hash32('timber', seed));
  const top = o.top ?? topCut('flat', rng, { age }), cs = lod > 1 ? 1 : lod > 0 ? 2 : 3, ol = outlineOf(w / 2, d / 2, round, cs), splits = lod > 1 ? [] : (o.splits ?? []).slice(0, lod > 0 ? 2 : 99), isRound = round >= Math.min(w, d) / 2 - 1e-4;
  // the columns: the section's own corners, interior samples on the flat faces (the grain's fluting), and three per split (the mouth either side, the bottom of the V)
  const S = [], mark = (s, k = -1, r = 0) => S.push({ s: ((s % ol.len) + ol.len) % ol.len, k, r }), step = lod > 1 ? 99 : lod > 0 ? 0.07 : 0.04;
  for (let i = 0; i < ol.Q.length; i++) { mark(ol.cum[i]); const a = ol.cum[i], c = ol.cum[i + 1], n = Math.floor((c - a) / step); for (let k = 1; k < n; k++) mark(a + (c - a) * k / n); }
  splits.forEach((c, k) => { mark(c.s - c.hw, k, -1); mark(c.s, k, 0); mark(c.s + c.hw, k, 1); });
  S.sort((p, q) => p.s - q.s); const U = []; for (const q of S) { const l = U[U.length - 1]; if (l && q.s - l.s < 4e-4) { if (q.k >= 0 && l.k < 0) U[U.length - 1] = q; continue; } U.push(q); }
  const M = U.length, topY = (x, z) => L + top.tx * x + top.tz * z - top.pkx * Math.abs(x) - top.pkz * Math.abs(z) + top.rag * (noise2(x * 37 + 5, z * 37 + 9, seed) - 0.5);
  let minTop = L; for (const q of U) { const p = ol.at(q.s); minTop = Math.min(minTop, topY(p.x, p.z) - 0.012); }
  // the rows: the foot (a small inset end), absolute rows up the length, then rows hung from the cut itself (so the weathered edge follows the slant)
  const zone = Math.min(0.9, L * 0.4), ROW = [{ k: 'abs', v: 0, ins: 1 }, { k: 'abs', v: 0.012 }];
  const yMax = minTop - zone - 0.02, stepY = clamp(L / (lod > 1 ? 3 : lod > 0 ? 8 : 15), 0.07, 0.34); for (let y = 0.05 + stepY * 0.5; y < yMax; y += stepY) ROW.push({ k: 'abs', v: y });
  for (const dd of lod > 1 ? [0.5, 0.012, 0] : lod > 0 ? [0.55, 0.3, 0.1, 0.03, 0] : [0.9, 0.62, 0.42, 0.28, 0.18, 0.11, 0.065, 0.035, 0.016, 0.006, 0]) ROW.push({ k: 'top', v: dd * zone / 0.9 });
  if (cap) { ROW.length = 0; ROW.push({ k: 'abs', v: 0, ins: 1 }, { k: 'abs', v: 0.012 }); for (let y = stepY; y < L - 0.04; y += stepY) ROW.push({ k: 'abs', v: y }); ROW.push({ k: 'top', v: 0.012 }, { k: 'top', v: 0, ins: 1 }); }
  const depthOf = (c, y, tY) => { const u = c.top ? (tY - y) / c.len : (y - c.y0) / c.len; if (u < 0 || u > 1) return 0; return c.top ? c.depth * Math.pow(1 - u, 0.85) : c.depth * Math.pow(Math.sin(Math.PI * u), 0.7); };
  const pos = (i, j) => {
    const R = ROW[i], q = U[j], c = q.k >= 0 ? splits[q.k] : null, y0 = R.k === 'abs' ? R.v : 0, mer = c ? (noise2(y0 * 3 + c.ph, c.ph, seed) - 0.5) * 0.012 : 0, p = ol.at(q.s + mer), tY = topY(p.x, p.z);
    const y = R.k === 'top' ? tY - R.v : Math.min(R.v, tY - 0.004), dT = tY - y, t = clamp(y / L, 0, 1);
    const e = (top.soft ?? 0) * (1 - clamp(dT / 0.05, 0, 1)) + (R.ins === 1 && R.k === 'abs' ? 0.05 : 0) + (R.ins === 1 && R.k === 'top' ? 0.05 : 0), foot = rot * (1 - smoothstep(0.0, 0.34, Math.abs(y - rotAt))) ;
    const sx = lerp(1, w1 / w, t) * (1 - e - foot), sz = lerp(1, d1 / d, t) * (1 - e - foot), fl = (noise2(q.s * 55 + 3, y * 2.4, seed) - 0.5) * 2 * flute * (0.4 + age), pu = c && q.r === 0 ? depthOf(c, y, tY) : 0;
    let x = p.x * sx + p.nx * (fl - pu), z = p.z * sz + p.nz * (fl - pu); const bw = Math.sin(Math.PI * t), tw = twist * t, cx = Math.cos(tw), sn = Math.sin(tw); [x, z] = [x * cx - z * sn, x * sn + z * cx];
    return [x + bow[0] * bw, y - (R.k === 'top' && R.v === 0 ? top.dish * 0.3 : 0), z + bow[1] * bw];
  };
  const cells = new Map(); splits.forEach((c, k) => { const jc = U.findIndex((q) => q.k === k && q.r === 0); if (jc >= 0) { cells.set(jc, c); cells.set((jc - 1 + M) % M, c); } });
  const partOf = (cell) => { const c = cells.get(cell.j); if (!c) return part; const tY = topY(cell.c[0], cell.c[2]); return depthOf(c, cell.c[1], tY) > 0.0008 ? shake : part; };
  const grid = []; for (let i = 0; i < ROW.length; i++) { grid.push([]); for (let j = 0; j < M; j++) grid[i].push(pos(i, j)); }
  b.grid(ROW.length, M, (i, j) => grid[i][j], { closed: true, part: partOf, shade: 0.5, crease: 0.62, out: [0, L * 0.5, 0] });
  const rim = grid[ROW.length - 1], cy = rim.reduce((a, p) => a + p[1], 0) / M - top.dish, cx0 = rim.reduce((a, p) => a + p[0], 0) / M, cz0 = rim.reduce((a, p) => a + p[2], 0) / M;
  b.grid(2, M, (i, j) => (i === 0 ? [cx0, cy, cz0] : rim[j]), { closed: true, part, shade: 0.5, crease: 0.9, out: [cx0, cy - 1, cz0] });
  if (cap) { const f = grid[0], fy = 0.0; b.grid(2, M, (i, j) => (i === 0 ? [0, fy, 0] : f[j]), { closed: true, part, shade: 0.5, crease: 0.9, out: [0, fy + 1, 0] }); }
  return { L, topY };
}

// ---------------------------------------------------------------- a post in the ground, and a member between two points
/**
 * A post: c the ground point it stands on, yaw (its x along the line), h above the ground, sink below it. o: { w, d, w1, d1, round, top ('flat' | 'bevel' | 'peak' | 'point' | 'ragged'), lean [along, across]
 * radians, age, care, seed, lod, splits (a count scale 0..2) }. Splits grow with age and neglect. Returns the topCut used.
 */
export function post(b, c, o = {}) {
  const { h = 1.5, sink = 0.35, w = 0.17, d = 0.15, yaw = 0, lean = [0, 0], age = 0.5, care = 0.6, seed = 1, lod = 0, kind = 'bevel' } = o, rng = rngOf(hash32('post', seed)), ol = outlineOf(w / 2, d / 2, o.round ?? 0.014, 3), L = h + sink;
  const tc = o.topCut ?? topCut(kind, rng, { age }), g = clamp(age * (1.2 - 0.4 * care), 0, 1), k = o.splits ?? 1;
  const sp = o.splitList ?? splitsOf(rng, ol, { L, n: Math.round((1 + 3 * g) * k), m: Math.round((0.6 + 2.6 * g) * k), depth: 0.016 + 0.016 * g, round: (o.round ?? 0) >= Math.min(w, d) / 2 - 1e-4 });
  b.at(T.chain(T.move(c[0], c[1] - sink, c[2]), T.rotY(yaw), T.rotZ(lean[0]), T.rotX(lean[1])), () => timber(b, { L, w, d, w1: o.w1 ?? w * 0.9, d1: o.d1 ?? d * 0.92, round: o.round ?? 0.014, part: o.part ?? FP.post, shake: o.shake ?? FP.shake, top: tc, seed, age, lod, splits: sp, bow: o.bow ?? [(rng() - 0.5) * 0.008, (rng() - 0.5) * 0.008], twist: o.twist ?? (rng() - 0.5) * 0.05, flute: o.flute ?? 0.007, rot: (0.02 + 0.05 * g) * (o.rot ?? 1), rotAt: sink + 0.02 }));
  if (o.extra) b.at(T.chain(T.move(c[0], c[1], c[2]), T.rotY(yaw), T.rotZ(lean[0]), T.rotX(lean[1])), () => o.extra(b));
  return tc;
}
/** a bar from a to c (a rail, a gate bar, a brace): w across (toward `hint`), d the other way, tapered to w1, d1; both ends sawn and capped; its grain role by direction */
export function member(b, a, c, o = {}) {
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], L = Math.hypot(v[0], v[1], v[2]); if (L < 1e-4) return b;
  const u = v.map((q) => q / L); let h = o.hint ?? [0, 0, 1]; const k = h[0] * u[0] + h[1] * u[1] + h[2] * u[2]; if (Math.abs(k) > 0.95) h = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const hx = [h[0] - k * u[0], h[1] - k * u[1], h[2] - k * u[2]], hl = Math.hypot(...hx), x = hx.map((q) => q / hl), z = [x[1] * u[2] - x[2] * u[1], x[2] * u[0] - x[0] * u[2], x[0] * u[1] - x[1] * u[0]];
  const part = o.part ?? railOf(u[0], u[2]), age = o.age ?? 0.5, seed = o.seed ?? 1, rng = rngOf(hash32('member', seed)), ol = outlineOf((o.w ?? 0.09) / 2, (o.d ?? 0.04) / 2, o.round ?? 0.008, 2);
  const sp = o.splitList ?? ((o.lod ?? 0) > 1 ? [] : splitsOf(rng, ol, { L, n: o.checks ?? 1, m: o.shakes ?? 0, depth: 0.006 + 0.006 * age }));
  return b.at([x[0], u[0], z[0], a[0], x[1], u[1], z[1], a[1], x[2], u[2], z[2], a[2]], () => timber(b, { L, w: o.w ?? 0.09, d: o.d ?? 0.04, w1: o.w1, d1: o.d1, round: o.round ?? 0.008, part, shake: o.shake ?? FP.shake, top: o.top ?? { ...topCut('flat', rng, { age: age * 0.5 }), dish: 0 }, cap: true, seed, age, lod: o.lod ?? 0, bow: o.bow ?? [0, 0], flute: 0.002, splits: sp }));
}

// ---------------------------------------------------------------- iron: the hardware of a gate
/** a nail head or a bolt end on a face: p the point on the surface, n the way out */
export function nail(b, p, n, r = 0.006, part = FP.frame) { const t = 0.005; return b.tube({ pts: [p, [p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t]], r, sides: 5, part, shade: 0.4, caps: true }); }
/** a strap hinge in the leaf's frame (the pin at x = px, y, the strap along +x over the face at z): a tapering flat strap, the eye round the pin, bolts along it */
export function strapHinge(b, { x = -0.012, y = 0.3, len = 0.62, z = 0.045, h = 0.046, lod = 0, part = FP.frame }) {
  const th = 0.007; b.at(T.move(x, y, z), () => {
    b.extrude({ poly: [[0, -h / 2], [len, -h * 0.28], [len + 0.02, 0], [len, h * 0.28], [0, h / 2]], depth: th, z0: 0, part, shade: 0.4, bevel: 0.0015, crease: 0.7 });
    b.tube({ pts: [[0.0, h * 0.5, -0.0], [0.0, -h * 0.5, 0.0]], r: 0.011, sides: lod ? 5 : 7, part, shade: 0.4, caps: true });
    if (lod < 2) for (const f of [0.18, 0.5, 0.8]) nail(b, [len * f, 0, th], [0, 0, 1], 0.0085, part);
  });
}
/** a pintle on a hanging post: a bolt through it and the pin standing up from it; p the point on the post's face toward the gate, dir the way out (unit, in the post's frame) */
export function pintle(b, p, { len = 0.2, through = 0.17, part = FP.frame } = {}) {
  b.tube({ pts: [[p[0] - through, p[1], p[2]], [p[0] + 0.02, p[1], p[2]]], r: 0.0095, sides: 6, part, shade: 0.4, caps: true });
  b.tube({ pts: [[p[0] + 0.02, p[1] - 0.012, p[2]], [p[0] + 0.02, p[1] + 0.05, p[2]]], r: 0.0095, sides: 6, part, shade: 0.4, caps: true });
  b.tube({ pts: [[p[0] - through, p[1], p[2]], [p[0] - through - 0.006, p[1], p[2]]], r: 0.019, sides: 6, part, shade: 0.4, caps: true });
}
/** a gate catch on the closing post: a hook and a keeper plate (the post's frame, x toward the gate) */
export function catchIron(b, c, { part = FP.frame } = {}) {
  b.box({ c: [c[0], c[1], c[2]], s: [0.012, 0.12, 0.035], round: 0.004, seg: 1, part, shade: 0.4 });
  b.tube({ pts: [[c[0], c[1], c[2]], [c[0] + 0.05, c[1], c[2]], [c[0] + 0.065, c[1] - 0.02, c[2]]], r: 0.007, sides: 5, part, shade: 0.4, caps: true });
}
