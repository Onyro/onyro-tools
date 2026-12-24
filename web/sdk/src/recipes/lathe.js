// lathe.js: THE LATHE FROM A PROFILE. Any round thing turned on a lathe or blown round an axis is one profile curve: a bottle, a jar, a vase, a lamp base, a column, a baluster, a bowl. Pure JS (no three.js), deterministic, so Node checks it and any recipe can build on it. profile point = [r, y] or [r, y, 1] (sharp: a corner), with optional tangent handles (sdk/src/recipes/curve.js): r the radius, y the height, both in metres sampleProfile(pts, n) -> [{ r, y, corner }] the curve sampled n steps a span; corners at sharp points and where the line turns more than 40 degrees offsetProfile(S, d) -> [{ r, y, corner }] the same line moved d metres along its own inward normal (a wall's inner face), r kept >= 0 clipLine(L, y0, y1) -> [{ r, y, corner }] the line from its first rise through y0 to its first rise through y1, cut exactly there (a floor, a fill level) shell(o) -> { outline } a hollow vessel's cross-section as one closed line: the outer face up from the foot, the lip, the inner face down, the floor with its punt. o: { outer (sampled), wall, base (floor thickness), punt (height of the kick-up, m), puntR (its radius, m), lip: 'plain'|'round'|'bead'|'flare', bead (m) } latheMesh(line, { seg, uv: 'arc' | 'height', close }) -> { positions, normals, uvs, index, tris } the line turned round the y axis (Float32Array / Uint32Array), corners split for crisp edges bandMesh(line, { y0, y1, a0, a1, lift, seg }) -> mesh a band of the turned surface between two heights and two angles, lifted off it (a label, a wrap, a sleeve): uv 0..1 across both Detail: seg (around) and n (along) are the caller's levels; the bottle uses 64 x 8, 32 x 4, 14 x 2.
import { sampleCurve, isSharp } from './curve.js';

const TAU = Math.PI * 2;
export const LATHE_LODS = [{ seg: 64, n: 8, tol: 0.00007 }, { seg: 32, n: 4, tol: 0.0003 }, { seg: 14, n: 2, tol: 0.0012 }];   // tol: the bottle thins its outline to this many metres from the editor curve
export const latheLod = (lod) => LATHE_LODS[Math.min(LATHE_LODS.length - 1, Math.max(0, lod | 0))];

/** the profile sampled: n steps a span, corners kept */
export function sampleProfile(pts, n = 8, tol = 0) {
  const P = (pts ?? []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]));
  if (P.length < 2) return P.map((p) => ({ r: Math.max(0, +p[0]), y: +p[1], corner: false }));
  if (tol > 0) return sampleAdaptive(P, n, tol);
  const poly = sampleCurve(P, n), out = poly.map(([r, y], i) => ({ r: Math.max(0, r), y, corner: i % n === 0 && isSharp(P[i / n]) }));
  markTurns(out); return dedupe(out);
}
/*
 * the same spline the editor draws (curve.js sampleCurve), sampled finely (12 steps a span) and thinned
 * to the fewest points that stay within tol metres of it (Douglas-Peucker, run by run between the sharp points, which are always kept): a tight fillet gets many points, a long straight
 * side two, and no corner is ever cut or chorded over. A coarse n x spans polyline cut every shoulder by up to 4 mm.
 */
function sampleAdaptive(P, n, tol) {
  const F = 12, poly = sampleCurve(P, F), keep = new Array(poly.length).fill(false), sharp = [];
  keep[0] = keep[poly.length - 1] = true;
  for (let k = 0; k < P.length; k++) if (isSharp(P[k])) { keep[k * F] = true; sharp.push(k * F); }
  const dpr = (a, b) => { let worst = 0, at = -1; const A = poly[a], B = poly[b], dr = B[0] - A[0], dy = B[1] - A[1], l2 = dr * dr + dy * dy;
    for (let i = a + 1; i < b; i++) { const t = l2 > 1e-18 ? Math.max(0, Math.min(1, ((poly[i][0] - A[0]) * dr + (poly[i][1] - A[1]) * dy) / l2)) : 0, d = Math.hypot(A[0] + t * dr - poly[i][0], A[1] + t * dy - poly[i][1]); if (d > worst) { worst = d; at = i; } }
    if (worst > tol && at > 0) { keep[at] = true; dpr(a, at); dpr(at, b); } };
  const ends = [0, ...sharp.filter((i) => i > 0 && i < poly.length - 1), poly.length - 1]; for (let k = 1; k < ends.length; k++) dpr(ends[k - 1], ends[k]);
  const out = []; poly.forEach(([r, y], i) => { if (keep[i]) out.push({ r: Math.max(0, r), y, corner: i % F === 0 && isSharp(P[i / F]) }); });
  markTurns(out); return dedupe(out);
}
function markTurns(L, deg = 40) {
  const c = Math.cos(deg * Math.PI / 180);
  for (let i = 1; i < L.length - 1; i++) { const a = L[i - 1], b = L[i], d = L[i + 1], ux = b.r - a.r, uy = b.y - a.y, vx = d.r - b.r, vy = d.y - b.y, lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); if (lu > 1e-9 && lv > 1e-9 && (ux * vx + uy * vy) / (lu * lv) < c) b.corner = true; }
}
function dedupe(L) { const out = []; for (const p of L) { const q = out[out.length - 1]; if (q && Math.hypot(q.r - p.r, q.y - p.y) < 1e-6) { q.corner ||= p.corner; continue; } out.push({ ...p }); } return out; }
/** the line's own normal at i (to the right of its direction: outward for a line running up the outside of a vessel) */
function normalAt(L, i) {
  const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], dx = b.r - a.r, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return [dy / l, -dx / l];
}
/** the line moved d along its inward normal (a wall's inner face); radius clamped at the axis */
export function offsetProfile(S, d) {
  /*
 * a MITRE offset, each point moved by the sum of its two steps' normals over (1 + their dot): every step lands exactly d from its original, whatever the spacing of the samples
 * (the central-difference normal left the wall 15% thin at the coarse levels); a very sharp turn falls back to the averaged normal, the length capped
 */
  const sn = (i) => { const a = S[i], b = S[i + 1], dx = b.r - a.r, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  return untangle(S.map((p, i) => { let nr, ny; const a = i > 0 ? sn(i - 1) : null, b = i < S.length - 1 ? sn(i) : null;
    if (!a || !b) [nr, ny] = a ?? b ?? [0, 0];
    else { const dot = a[0] * b[0] + a[1] * b[1]; if (dot > -0.2) { const k = 1 / (1 + dot); nr = (a[0] + b[0]) * k; ny = (a[1] + b[1]) * k; } else [nr, ny] = normalAt(S, i); }
    return { r: Math.max(0, p.r - nr * d), y: p.y - ny * d, corner: p.corner }; })); }
/*
 * an inward offset round a tight shoulder crosses itself (the Bordeaux's inner face looped 3 mm out through its own wall at 206 mm, the olive oil's 1.6 mm):
 * where two steps within 24 of each other cross, the loop between them goes and the crossing becomes a corner
 */
function untangle(O) {
  const L = O.slice(), W = 24;
  const cross = (a, b, c, e) => { const d1r = b.r - a.r, d1y = b.y - a.y, d2r = e.r - c.r, d2y = e.y - c.y, den = d1r * d2y - d1y * d2r; if (Math.abs(den) < 1e-14) return null;
    const s = ((c.r - a.r) * d2y - (c.y - a.y) * d2r) / den, u = ((c.r - a.r) * d1y - (c.y - a.y) * d1r) / den; return s > 1e-9 && s < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? { r: a.r + s * d1r, y: a.y + s * d1y, corner: true } : null; };
  for (let i = 0; i < L.length - 3; i++) for (let j = Math.min(L.length - 2, i + W); j > i + 1; j--) { const X = cross(L[i], L[i + 1], L[j], L[j + 1]); if (X) { L.splice(i + 1, j - i, X); break; } }
  return L;
}
const lerp = (a, b, t) => a + (b - a) * t;
/* the line from its first rise through y0 to its first rise through y1, both cuts interpolated */
export function clipLine(L, y0, y1 = Infinity) {
  const out = [], at = (a, b, y) => { const f = (y - a.y) / ((b.y - a.y) || 1e-9); return { r: Math.max(0, lerp(a.r, b.r, f)), y, corner: true }; };
  let on = false;
  for (let i = 0; i < L.length; i++) {
    const p = L[i], q = L[i - 1];
    if (!on) { if (p.y < y0) continue; on = true; out.push(q && q.y < y0 ? at(q, p, y0) : { ...p }); if (out[0].y >= y1) return out; }
    if (p.y > y1) { out.push(at(q ?? p, p, y1)); break; }
    out.push({ ...p });
  }
  return dedupe(out);
}

/** a hollow vessel's closed cross-section: up from the axis under the punt, out to the heel, up the outside, round the lip, down the inside, across the floor to the axis */
export function shell(o) {
  const t = Math.max(0.0004, +o.wall || 0.003), base = Math.max(t, +o.base || t * 2), outer0 = dedupe((o.outer ?? []).map((p) => (p.y < 0 ? { ...p, y: 0 } : p)));   // a spline dipping below the floor is laid on it, not cut off (the foot kept its radius)
  if (outer0.length < 2) return { outline: [], inner: [], outer: [] };
  /* the lip: a bead swells the last millimetres outward, a flare turns them out */
  const top = outer0[outer0.length - 1].y, bead = o.lip === 'bead' ? Math.max(t, +o.bead || t * 1.6) : 0, flare = o.lip === 'flare' ? t * 2.5 : 0, band = Math.max(t * 3, (bead || flare) * 2.2);
  const outer = outer0.map((p) => { const k = Math.max(0, 1 - (top - p.y) / band); return { ...p, r: p.r + bead * Math.sin(Math.PI * Math.min(1, k * 1.15)) + flare * k * k }; });
  const inner = clipLine(offsetProfile(outer, t), base);
  if (inner.length < 2) return { outline: [], inner: [], outer };
  const R = outer[0].r, pr = Math.min(R * 0.92, Math.max(0, o.puntR == null ? R * 0.75 : +o.puntR)), ph = pr > 0 ? Math.max(0, Math.min(+o.punt || 0, (inner[inner.length - 1].y - base) * 0.6)) : 0, N = 8;
  const dome = (r) => (r < pr ? ph * Math.cos((r / pr) * Math.PI / 2) : 0);
  const line = [];
  /* under the foot: the kick-up dome from the axis down to the floor, then out to the heel */
  if (ph > 0) for (let k = 0; k <= N; k++) { const r = (k / N) * pr; line.push({ r, y: dome(r), corner: k === 0 || k === N }); }
  else line.push({ r: 0, y: 0, corner: true });
  for (let i = 0; i < outer.length; i++) line.push({ ...outer[i], corner: i === 0 ? true : outer[i].corner });
  /* round the lip: a half turn from the outer top to the inner top */
  const a = outer[outer.length - 1], b = inner[inner.length - 1], mr = (a.r + b.r) / 2, my = (a.y + b.y) / 2, hr = (a.r - b.r) / 2, LIP = 6, rise = o.lip === 'flat' ? 0.15 : 0.9;
  for (let k = 1; k < LIP; k++) { const th = (k / LIP) * Math.PI; line.push({ r: mr + hr * Math.cos(th), y: my + Math.abs(hr) * Math.sin(th) * rise, corner: false }); }
  for (let i = inner.length - 1; i >= 0; i--) line.push({ ...inner[i], corner: i === 0 });
  /* the floor inside: from the inner wall's foot to the axis, over the punt a floor's thickness above its underside */
  const r0 = inner[0].r; for (let k = 1; k <= N; k++) { const r = r0 * (1 - k / N); line.push({ r, y: base + dome(r), corner: k === N }); }
  return { outline: dedupe(line), inner, outer, base, punt: ph, puntR: pr, wall: t };
}

/** a line turned round the y axis: one ring of seg + 1 vertices (the seam duplicated for uvs) a profile vertex, two rings at a corner (one normal each side) */
export function latheMesh(line, o = {}) {
  const seg = Math.max(3, o.seg | 0 || 32), L = line, nL = L.length; if (nL < 2) return { positions: new Float32Array(0), normals: new Float32Array(0), uvs: new Float32Array(0), index: new Uint32Array(0), tris: 0 };
  // per profile vertex: one or two 2D normals (segment normals at a corner, the averaged one elsewhere)
  const segN = []; for (let i = 0; i < nL - 1; i++) { const dx = L[i + 1].r - L[i].r, dy = L[i + 1].y - L[i].y, l = Math.hypot(dx, dy) || 1; segN.push([dy / l, -dx / l]); }
  const acc = [0]; for (let i = 1; i < nL; i++) acc.push(acc[i - 1] + Math.hypot(L[i].r - L[i - 1].r, L[i].y - L[i - 1].y)); const len = acc[nL - 1] || 1;
  const ymin = Math.min(...L.map((p) => p.y)), ymax = Math.max(...L.map((p) => p.y)), hy = ymax - ymin || 1;
  const rows = []; // { r, y, n: [nr, ny], v }
  for (let i = 0; i < nL; i++) {
    const p = L[i], v = o.uv === 'height' ? (p.y - ymin) / hy : acc[i] / len, a = segN[Math.max(0, i - 1)], b = segN[Math.min(nL - 2, i)];
    if (p.corner && i > 0 && i < nL - 1) { rows.push({ r: p.r, y: p.y, n: a, v, cut: true }); rows.push({ r: p.r, y: p.y, n: b, v }); }
    else { const nx = a[0] + b[0], ny = a[1] + b[1], l = Math.hypot(nx, ny) || 1; rows.push({ r: p.r, y: p.y, n: [nx / l, ny / l], v }); }
  }
  const W = seg + 1, nv = rows.length * W, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2);
  rows.forEach((q, j) => { for (let s = 0; s <= seg; s++) { const th = (s / seg) * TAU, c = Math.cos(th), sn = Math.sin(th), k = j * W + s; P.set([q.r * c, q.y, -q.r * sn], k * 3); N.set([q.n[0] * c, q.n[1], -q.n[0] * sn], k * 3); U.set([s / seg, q.v], k * 2); } });
  const I = []; for (let j = 0; j < rows.length - 1; j++) { if (rows[j].cut) continue; if (rows[j].r < 1e-7 && rows[j + 1].r < 1e-7) continue; for (let s = 0; s < seg; s++) { const a = j * W + s, b = a + 1, c = a + W, d = c + 1; I.push(a, b, c, b, d, c); } }
  const index = new Uint32Array(I); return { positions: P, normals: N, uvs: U, index, tris: index.length / 3 };
}
/** the turned surface between heights y0..y1 and angles a0..a1 (radians), lifted along its normal (a label on a bottle): uv u across the angle, v up the height */
export function bandMesh(line, o = {}) {
  const y0 = +o.y0, y1 = +o.y1, a0 = +o.a0 || 0, a1 = o.a1 == null ? TAU : +o.a1, lift = +o.lift || 0.0005, seg = Math.max(3, o.seg | 0 || 32), rows = Math.max(2, o.rows | 0 || 16);
  const L = line.filter((p, i) => i === 0 || p.y >= line[i - 1].y - 1e-9);   // the outside runs up: the band reads it as r(y)
  const rAt = (y) => { for (let i = 1; i < L.length; i++) if (L[i].y >= y) { const a = L[i - 1], b = L[i], f = (y - a.y) / ((b.y - a.y) || 1e-9); return [lerp(a.r, b.r, f), Math.atan2(b.r - a.r, b.y - a.y)]; } const q = L[L.length - 1]; return [q.r, 0]; };
  const W = seg + 1, P = [], N = [], U = [], I = [];
  for (let j = 0; j <= rows; j++) { const v = j / rows, y = lerp(y0, y1, v), [r, tilt] = rAt(y), nr = Math.cos(tilt), ny = -Math.sin(tilt);
    for (let s = 0; s <= seg; s++) { const u = s / seg, th = lerp(a0, a1, u), c = Math.cos(th), sn = Math.sin(th), R = r + nr * lift; P.push(R * c, y + ny * lift, -R * sn); N.push(nr * c, ny, -nr * sn); U.push(u, v); } }
  for (let j = 0; j < rows; j++) for (let s = 0; s < seg; s++) { const a = j * W + s, b = a + 1, c = a + W, d = c + 1; I.push(a, b, c, b, d, c); }
  return { positions: new Float32Array(P), normals: new Float32Array(N), uvs: new Float32Array(U), index: new Uint32Array(I), tris: I.length / 3 };
}
/** a solid of revolution from a line that starts and ends on the axis (a stopper, a cap, a knob): latheMesh with the ends closed */
export function solidMesh(line, o = {}) { const L = line.slice(); if (L.length && L[0].r > 1e-6) L.unshift({ r: 0, y: L[0].y, corner: true }); if (L.length && L[L.length - 1].r > 1e-6) L.push({ r: 0, y: L[L.length - 1].y, corner: true }); if (L.length > 2) { L[1].corner = true; L[L.length - 2].corner = true; } return latheMesh(L, o); }
