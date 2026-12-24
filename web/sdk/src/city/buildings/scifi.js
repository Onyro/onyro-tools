// scifi.js: the machine half of the grammar. Lofts from cross-sections, lathes, geodesic domes and hyperboloids;
// sci-fi recipes (landed ship, hangar, landing pad, control tower, dome habitat, comms mast and dish, cooling tower,
// reactor, container stack, alien pods); facade and roof parts (light strips, pipes, holo billboards, fins, greebles,
// solar, antennas, shafts, terrace planters, cantilever soffits). Everything is generated from numbers and hashes:
// no models, no textures. Sizes follow real kit: ISO containers 6.06 × 2.44 × 2.59 m, hangar doors 6–9 m, pads 20–40 m.
// Methods only: lofting and lathing (surfaces of revolution), class I geodesic subdivision (Fuller), superellipses (Lamé).
import { GB, glassPack, woodPack, W_, G_, M_ } from './building.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const UP = [0, 1, 0];
// masonry vertex kinds that force a machine surface; + scorch (0..1) × 0.45 rides in the fraction
export const MK = { ribbed: 8, panels: 9, concrete: 10, composite: 11 };
export const G2 = { strip: 6, solar: 7, holo: 8, membrane: 9, canopy: 10 };
export const M2 = { hazard: 6, white: 7, dark: 8 };
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2]] : [p[0] * -n[2] + p[2] * n[0], p[1]];
const strip = (hue, w = 1, h = 0.08) => glassPack(hue / 8, w, h, G2.strip);

// ---- surfaces --------------------------------------------------------------------------------------------------------
// loft through rings of equal length (closed around); u = metres around, v = metres along. orient(i, j, p) gives a
// direction the normal should face (default: away from the ring's centre). kindAt(i, j) lets the kind vary per ring.
export function loft(gb, rings, rec, kindAt, { orient = null, flip = false, open = false, swap = false } = {}) {
  const n = rings.length, m = rings[0].length, base = gb.count, mm = open ? m : m + 1;
  const cen = rings.map(r => mul(r.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / m));
  const vAcc = [0]; for (let i = 1; i < n; i++) vAcc.push(vAcc[i - 1] + len(sub(cen[i], cen[i - 1])));
  const kf = typeof kindAt === 'function' ? kindAt : () => kindAt;
  for (let i = 0; i < n; i++) {
    let ua = 0;
    for (let j = 0; j < mm; j++) {
      const jj = j % m, p = rings[i][jj];
      if (j > 0) ua += len(sub(p, rings[i][(j - 1) % m]));
      const along = sub(rings[Math.min(i + 1, n - 1)][jj], rings[Math.max(i - 1, 0)][jj]);
      const around = open ? sub(rings[i][Math.min(jj + 1, m - 1)], rings[i][Math.max(jj - 1, 0)]) : sub(rings[i][(jj + 1) % m], rings[i][(jj - 1 + m) % m]);
      let nn = cross(around, along);
      const ref = orient ? orient(i, jj, p) : sub(p, cen[i]);
      if (len(nn) < 1e-9) nn = len(ref) > 1e-9 ? ref : along;
      nn = norm(nn); if (dot(nn, ref) < 0) nn = mul(nn, -1); if (flip) nn = mul(nn, -1);
      gb.vert(p, nn, swap ? vAcc[i] : ua, swap ? ua : vAcc[i], rec, kf(i, jj));
    }
  }
  const P = k => [gb.pos[k * 3], gb.pos[k * 3 + 1], gb.pos[k * 3 + 2]], Nv = k => [gb.nrm[k * 3], gb.nrm[k * 3 + 1], gb.nrm[k * 3 + 2]];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < mm - 1; j++) {
    const a = base + i * mm + j, b = a + 1, c = a + mm, d = c + 1;
    const fn = cross(sub(P(b), P(a)), sub(P(c), P(a))), fn2 = cross(sub(P(d), P(b)), sub(P(c), P(b)));
    const ok = dot(len(fn) > 1e-10 ? fn : fn2, add(Nv(a), Nv(d))) > 0;
    if (ok) gb.idx.push(a, b, c, b, d, c); else gb.idx.push(a, c, b, b, c, d);
  }
}
export const ring = (o, X, Y, rx, ry, m, e = 2, ph = 0, f = null) => Array.from({ length: m }, (_, j) => {
  const a = ph + j * 2 * Math.PI / m, c = Math.cos(a), s = Math.sin(a), k = f ? f(a) : 1;
  return add(o, add(mul(X, rx * k * Math.sign(c) * Math.pow(Math.abs(c), 2 / e)), mul(Y, ry * k * Math.sign(s) * Math.pow(Math.abs(s), 2 / e))));
});
// surface of revolution about an axis through c: prof = [[r, y], ...]. The outside is to the right of the profile's
// direction of travel (up an outer wall, inward across a top), so lips, rims and discs face the right way.
export function lathe(gb, c, prof, seg, rec, kind, { inside = false, axis = UP, ph = 0 } = {}) {
  const A = norm(axis), X = norm(Math.abs(A[1]) > 0.9 ? cross(A, [0, 0, 1]) : cross(A, UP)), Y = cross(A, X);
  const rings = prof.map(([r, y]) => ring(add(c, mul(A, y)), X, Y, Math.max(r, 1e-4), Math.max(r, 1e-4), seg, 2, ph));
  const nrm = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)]; return [b[1] - a[1], -(b[0] - a[0])]; });
  loft(gb, rings, rec, kind, { orient: (i, j, p) => { const rad = sub(p, add(c, mul(A, prof[i][1]))), rl = len(rad), ref = add(mul(rl > 1e-6 ? mul(rad, 1 / rl) : X, nrm[i][0]), mul(A, nrm[i][1])); return inside ? mul(ref, -1) : ref; } });
}
// geodesic hemisphere: icosahedron with a vertex at the pole, each face split f × f, pushed to the sphere
export function geodesic(c, r, f = 4) {
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  // rotate vertex 0 to the pole
  const p0 = V[0], ax = norm(cross(p0, UP)), ang = Math.acos(clamp(dot(p0, UP), -1, 1));
  const rot = v => { const c2 = Math.cos(ang), s2 = Math.sin(ang); return add(add(mul(v, c2), mul(cross(ax, v), s2)), mul(ax, dot(ax, v) * (1 - c2))); };
  V = V.map(rot);
  const tris = [];
  for (const [ia, ib, ic] of F) {
    const A = V[ia], B = V[ib], C = V[ic], pt = (i, j) => norm(add(A, add(mul(sub(B, A), i / f), mul(sub(C, A), j / f))));
    for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) {
      tris.push([pt(i, j), pt(i + 1, j), pt(i, j + 1)]);
      if (i + j < f - 1) tris.push([pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]);
    }
  }
  return tris.filter(T => (T[0][1] + T[1][1] + T[2][1]) / 3 > 0.02)
    .map(T => T.map(p => { const q = p[1] < 0.03 ? norm([p[0], 0, p[2]]) : p; return [c[0] + q[0] * r, c[1] + q[1] * r, c[2] + q[2] * r]; }));
}
const tri3 = (gb, T, n, rec, kind, uv = [[0, 0], [1, 0], [0.5, 1]]) => gb.poly(T, n, uv, rec, kind);
// a flat slab from an outline in a plane (o, X, Y), thickness t along the plane normal
function slab(gb, o, X, Y, pts, t, rec, kind) {
  const Nn = norm(cross(X, Y)), P = (p, s) => add(add(o, add(mul(X, p[0]), mul(Y, p[1]))), mul(Nn, s * t / 2));
  const top = pts.map(p => P(p, 1)), bot = pts.map(p => P(p, -1)), uv = pts.map(p => [p[0], p[1]]);
  gb.poly(top, Nn, uv, rec, kind); gb.poly(bot, mul(Nn, -1), uv, rec, kind);
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length, e = sub(top[j], top[i]), en = norm(cross(e, Nn)), mid = mul(add(top[i], top[j]), 0.5);
    const outN = dot(en, sub(mid, P([pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length], 1))) < 0 ? mul(en, -1) : en;
    gb.poly([bot[i], bot[j], top[j], top[i]], outN, [[0, 0], [len(e), 0], [len(e), t], [0, t]], rec, kind);
  }
}
const vbox = (gb, c, X, Y, Z, rec, kind) => gb.box(c, X, Y, Z, rec, kind, uvAuto, null);
const hbox = (gb, c, sx, sy, sz, rec, kind, skip = null) => gb.box(c, [sx, 0, 0], [0, sy, 0], [0, 0, sz], rec, kind, uvAuto, skip);
const gquad = (gb, p, n, rec, kind) => gb.poly(p, n, [[0, 0], [1, 0], [1, 1], [0, 1]], rec, kind);
// convex inset by d (works on any convex CCW polygon)
export function insetPoly(poly, d) {
  const n = poly.length, lines = poly.map((a, i) => { const b = poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; return { p: [a[0] + nx * d, a[1] + nz * d], d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] }; });
  return lines.map((l1, i) => { const l0 = lines[(i - 1 + n) % n], den = l0.d[0] * l1.d[1] - l0.d[1] * l1.d[0]; if (Math.abs(den) < 1e-9) return l1.p; const t = ((l1.p[0] - l0.p[0]) * l1.d[1] - (l1.p[1] - l0.p[1]) * l1.d[0]) / den; return [l0.p[0] + l0.d[0] * t, l0.p[1] + l0.d[1] * t]; });
}
// round every convex corner with radius r (clamped to 45% of the shorter neighbour edge)
export function filletPoly(poly, r, seg = 5) {
  const n = poly.length, res = [];
  for (let i = 0; i < n; i++) {
    const p = poly[i], a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n];
    const da = [a[0] - p[0], a[1] - p[1]], db = [b[0] - p[0], b[1] - p[1]], la = Math.hypot(...da), lb = Math.hypot(...db);
    const ua = [da[0] / la, da[1] / la], ub = [db[0] / lb, db[1] / lb], cosT = clamp(ua[0] * ub[0] + ua[1] * ub[1], -1, 1), th = Math.acos(cosT);
    const crossZ = ua[0] * ub[1] - ua[1] * ub[0];
    if (th > Math.PI - 0.05 || crossZ > 0) { for (let k = 0; k <= seg; k++) res.push(p); continue; } /* straight or reflex: keep */
    const t = Math.min(r / Math.tan(th / 2), la * 0.45, lb * 0.45), rr = t * Math.tan(th / 2);
    const bis = norm([ua[0] + ub[0], 0, ua[1] + ub[1]]), cd = rr / Math.sin(th / 2), cc = [p[0] + bis[0] * cd, p[1] + bis[2] * cd];
    const s = [p[0] + ua[0] * t, p[1] + ua[1] * t], e = [p[0] + ub[0] * t, p[1] + ub[1] * t];
    let a0 = Math.atan2(s[1] - cc[1], s[0] - cc[0]), a1 = Math.atan2(e[1] - cc[1], e[0] - cc[0]);
    while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
    for (let k = 0; k <= seg; k++) { const an = a0 + (a1 - a0) * k / seg; res.push([cc[0] + Math.cos(an) * rr, cc[1] + Math.sin(an) * rr]); }
  }
  return res.filter((p, i) => { const q = res[(i + 1) % res.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
}

// ---- facade parts (called per facade, near and mid sets) ---------------------------------------------------------------
export function scifiFacade(x) {
  const { K, out, P, Nn, L, vol, floorAt, minT, hidden, rk, hh, ei, frontLike, party, opens, margin, bayW, nB, fbox, ruin, hue, vBot, hero } = x;
  if (party || ruin > 0.5 || vol.customOnly) return;
  const near = out[0], mid = out[1], top = minT - 0.15;
  const free = (u0, u1, v0, v1) => !opens.some(o => u1 > o.u0 - 0.12 && u0 < o.u1 + 0.12 && v1 > o.v0 - 0.12 && v0 < o.v1 + 0.12);
  if (K.lightStrips > 0 && hh(ei, 71, 3) < K.lightStrips && L > 1.5) {
    const lines = [top - 0.1]; for (let s = 1; s < vol.storeys; s++) if (floorAt(s) < top - 0.4) lines.push(floorAt(s) - 0.18);
    for (const v of lines) if (!hidden(L / 2, v)) for (const gb of [near.glass, mid.glass]) fbox(gb, 0.15, L - 0.15, v, v + 0.07, 0.0, 0.05, strip(hue, L, 0.07), 'local', ['-z']);
  }
  if (K.pipes > 0 && hh(ei, 72, 1) < K.pipes && L > 3) {
    const nP = 1 + Math.floor(hh(ei, 72, 2) * 2.99 * K.pipes);
    for (let k = 0; k < nP; k++) {
      const r = 0.1 + hh(ei, 72, 10 + k) * 0.2, u = k === 0 ? Math.max(r + 0.2, margin * 0.5) : margin + Math.round(hh(ei, 72, 20 + k) * nB) * bayW;
      if (u < r + 0.1 || u > L - r - 0.1 || !free(u - r, u + r, 0.5, top)) continue;
      const d = -(r + 0.06), y0 = vBot + 0.2, y1 = top - 0.1 - hh(ei, 72, 30 + k) * 2;
      for (const [gb, sg] of [[near.metal, 10], [mid.metal, 5]]) gb.cyl(P(u, y0, d), P(u, y1, d), r, sg, rk, k % 2 ? M2.dark : M_.pipe, {});
      near.metal.cyl(P(u, y1, d), P(u, y1 + r * 1.6, 0.05), r, 10, rk, k % 2 ? M2.dark : M_.pipe, {});
      for (let y = y0 + 1.2; y < y1; y += 2.4) { near.metal.cyl(P(u, y, d), P(u, y + 0.12, d), r + 0.035, 10, rk, M2.dark, { caps: true }); fbox(near.metal, u - 0.04, u + 0.04, y, y + 0.1, 0, -d - r * 0.6, M2.dark, 'local', ['-z']); }
    }
    if (vol.storeys >= 2 && hh(ei, 72, 5) < K.pipes * 0.7) { /* a duct along a floor line, under the window heads */
      const s = 1 + Math.floor(hh(ei, 72, 6) * (vol.storeys - 1)), v0 = floorAt(s) - 0.5, v1 = floorAt(s) - 0.08;
      const spans = []; let a = 0.3;
      for (const o of opens.filter(o2 => o2.v1 > v0 - 0.1 && o2.v0 < v1 + 0.1).sort((p, q) => p.u0 - q.u0)) { spans.push([a, o.u0 - 0.15]); a = o.u1 + 0.15; }
      spans.push([a, L - 0.3]);
      for (const [s0, s1] of spans) if (s1 - s0 > 0.8 && !hidden((s0 + s1) / 2, v1)) { fbox(near.metal, s0, s1, v0, v1, 0, 0.45, M2.dark, 'local', ['-z']); fbox(mid.metal, s0, s1, v0, v1, 0, 0.45, M2.dark, 'local', ['-z']); }
    }
  }
  if (K.holoSigns > 0 && frontLike && vol.storeys >= 3 && hh(ei, 73, 1) < K.holoSigns && L > 4) {
    const w = Math.min(L - 1.2, 3 + hh(ei, 73, 2) * 7), s0 = 2 + Math.floor(hh(ei, 73, 3) * Math.max(1, vol.storeys - 4)), v0 = floorAt(Math.min(s0, vol.storeys - 1));
    const h = Math.min(top - v0 - 0.4, vol.sH * (1.5 + hh(ei, 73, 4) * 2.5)), u0 = 0.6 + hh(ei, 73, 5) * (L - 1.2 - w), dd = -0.45;
    if (h > 1.5 && !hidden(u0 + w / 2, v0 + h / 2)) {
      const gk = glassPack(Math.floor(hh(ei, 73, 6) * 8) / 8, Math.min(3.15, w), Math.min(3.15, h), G2.holo);
      for (const gb of [near.glass, mid.glass]) gquad(gb, [P(u0, v0, dd), P(u0 + w, v0, dd), P(u0 + w, v0 + h, dd), P(u0, v0 + h, dd)], Nn, rk, gk);
      fbox(near.metal, u0 - 0.08, u0 + w + 0.08, v0 - 0.12, v0, 0, 0.5, M2.dark, 'local', ['-z']); fbox(near.metal, u0 - 0.08, u0 + w + 0.08, v0 + h, v0 + h + 0.1, 0, 0.5, M2.dark, 'local', ['-z']);
      for (const u of [u0 + 0.3, u0 + w - 0.3]) fbox(near.metal, u - 0.04, u + 0.04, v0 + h * 0.3, v0 + h * 0.3 + 0.08, 0, 0.44, M2.dark, 'local', ['-z']);
    }
  }
  if (K.fins > 0 && hh(ei, 74, 1) < K.fins && vol.storeys >= 2 && L > 4) {
    const D = 0.5 + K.fins * 1.0;
    if (hh(ei, 74, 2) < 0.6) {
      for (let k = 0; k <= nB; k++) { const u = margin + k * bayW; if (u < 0.3 || u > L - 0.3 || hidden(u, top - 1)) continue; for (const gb of [near.masonry, mid.masonry]) fbox(gb, u - 0.16, u + 0.16, vBot, top, 0.05, D, 0, 'facade', ['-z']); }
    } else for (let s = 1; s <= vol.storeys; s++) { /* giant louvres: a deep slab at each floor, a blade between */
      const v = s < vol.storeys ? floorAt(s) : top; if (v > top + 0.01 || hidden(L / 2, v - 0.3)) continue;
      for (const gb of [near.masonry, mid.masonry]) fbox(gb, 0, L, v - 0.22, v, 0.05, D, 0, 'facade', ['-z']);
      if (s < vol.storeys) fbox(near.masonry, 0, L, v - vol.sH * 0.45, v - vol.sH * 0.45 + 0.08, -D * 0.55, D, 2, 'facade', ['-z']);
    }
  }
  const FOL = woodPack(W_.foliage, 1, 1);
  if (K.timberFins > 0 && hh(ei, 80, 1) < K.timberFins && L > 3) { /* brise-soleil: slim timber fins over the facade */
    const D = 0.35 + K.timberFins * 0.35, stp = Math.max(0.55, bayW / 3);
    for (let u = 0.3, k = 0; u < L - 0.2; u += stp, k++) {
      if (hidden(u, top - 1)) continue;
      fbox(near.wood, u - 0.05, u + 0.05, 0.3, top, 0, D, woodPack(W_.raw, 0.1, Math.min(3.15, top)), 'local', ['-z']);
      if (k % 3 === 0) fbox(mid.wood, u - 0.06, u + 0.06, 0.3, top, 0, D, woodPack(W_.raw, 0.12, Math.min(3.15, top)), 'local', ['-z']);
    }
  }
  if (K.greenFacade > 0 && vol.storeys >= 2 && L > 2.5) { /* planted balconies: slab, planter, shrubs, hanging green */
    const D = 1.15;
    for (let s = 1; s < vol.storeys; s++) {
      const fl = floorAt(s);
      if (fl > top - 0.6 || hh(ei, 81, s) > K.greenFacade || hidden(L / 2, fl + 0.5)) continue;
      for (const gb of [near, mid]) fbox(gb.masonry, 0.1, L - 0.1, fl - 0.18, fl, 0.05, D, 2, 'facade', ['-z']);
      fbox(near.masonry, 0.1, L - 0.1, fl, fl + 0.45, -(D - 0.32), D, 2, 'facade', ['-z']);
      for (const gb of [near.wood, mid.wood]) fbox(gb, 0.15, L - 0.15, fl + 0.45, fl + 0.72 + hh(ei, 82, s) * 0.25, -(D - 0.28), D - 0.04, FOL, 'local', ['-z']);
      for (let u = 0.3, k = 0; u < L - 0.6; u += 0.9 + hh(ei, s, k) * 1.4, k++) {
        const t = hh(ei, s * 13 + k, 83);
        if (t < 0.45) fbox(near.wood, u, u + 0.4 + t, fl - 0.18 - 0.4 - t * 2.2, fl - 0.18, -(D - 0.12), D + 0.03, FOL, 'local', ['-z']);
        else if (t > 0.8) near.wood.dome(P(u + 0.4, fl + 0.6, -(D - 0.2)), 0.45 + (t - 0.8) * 2.5, 0.7 + (t - 0.8) * 4, rk, FOL, 7, 2);
      }
    }
  }
  if (K.greebles > 0) {
    const n = Math.round(L * K.greebles * (hero ? 0.8 : 0.45));
    for (let k = 0; k < n; k++) {
      const w = 0.3 + hh(ei, 75, k) * 0.9, h = 0.25 + hh(ei, 76, k) * 0.7, u = 0.3 + hh(ei, 77, k) * (L - 0.6 - w), v = 0.5 + hh(ei, 78, k) * Math.max(0.1, top - 1.2 - h);
      if (!free(u, u + w, v, v + h) || hidden(u + w / 2, v + h / 2)) continue;
      const t = hh(ei, 79, k);
      if (t < 0.45) fbox(near.metal, u, u + w, v, v + h, 0, 0.12 + t * 0.4, t < 0.2 ? M_.ac : M2.dark, 'local', ['-z']); /* boxes and vents */
      else if (t < 0.7) { fbox(near.masonry, u, u + w * 1.4, v, v + h * 1.3, 0, 0.04, 2, 'facade', ['-z']); if (hero) for (const [a, b] of [[u + 0.05, v + 0.05], [u + w * 1.4 - 0.05, v + h * 1.3 - 0.05]]) near.metal.cyl(P(a, b, -0.04), P(a, b, -0.07), 0.02, 6, rk, M2.dark, { caps: true }); }
      else if (t < 0.9) { const y = v + h * 0.5; near.metal.cyl(P(u, y, -0.08), P(Math.min(L - 0.3, u + 2 + w * 3), y, -0.08), 0.04, 6, rk, M2.dark, {}); } /* conduit */
      else fbox(near.glass, u, u + w, v, v + 0.05, 0, 0.04, strip((hue + 4) % 8, w, 0.05), 'local', ['-z']);
    }
  }
}

// ---- roof parts on flat roofs: solar, antennas, shafts, tanks; terrace planters; soffits under cantilevers ------------
export function scifiRoof(x) {
  const { K, vol, out, rec0, hh, Hy, P0, inPoly, hue, hero } = x;
  const near = out[0], mid = out[1], far = out[2], y = Hy + 0.03, vi = Math.round(Hy * 7);
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], at = (a, w, yy = y) => [P0.c[0] + P0.ax[0] * a + P0.aw[0] * w, yy, P0.c[1] + P0.ax[1] * a + P0.aw[1] * w];
  const inside = (a, w, m = 0.8) => [[a - m, w - m], [a + m, w - m], [a + m, w + m], [a - m, w + m]].every(([p, q]) => { const pp = at(p, q); return inPoly(vol.poly, pp[0], pp[2]); });
  if (vol.soffit) for (const gb of [near.masonry, mid.masonry, far.masonry]) gb.poly(vol.soffit.map(p => [p[0], vol.y0 + 0.01, p[1]]), [0, -1, 0], vol.soffit.map(p => [p[0], p[1]]), rec0, 2);
  if (vol.planters) { /* planted edge round a terrace */
    const n = vol.poly.length;
    for (let i = 0; i < n; i++) {
      const a = vol.poly[i], b = vol.poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue;
      const U = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L], Nn = [U[2], 0, -U[0]], o = [a[0] - Nn[0] * 1.0, y, a[1] - Nn[2] * 1.0];
      const c = add(o, add(mul(U, L / 2), [0, 0.35, 0]));
      vbox(near.masonry, c, mul(U, L / 2 - 0.6), [0, 0.35, 0], mul(Nn, 0.45), rec0, 2);
      for (const gb of [near.wood, mid.wood]) vbox(gb, add(c, [0, 0.47, 0]), mul(U, L / 2 - 0.7), [0, 0.14, 0], mul(Nn, 0.38), rec0, woodPack(W_.foliage, 1, 1));
      for (let u = 1.5; u < L - 1.5; u += 2.8 + hh(vi, i, Math.round(u)) * 2) {
        const p = add(o, add(mul(U, u), mul(Nn, -0.0))), k = hh(vi, i * 7, Math.round(u * 3)), hT = 1.6 + k * 3;
        if (k < 0.55) { near.wood.cyl(add(p, [0, 0.7, 0]), add(p, [0, 0.7 + hT * 0.6, 0]), 0.08, 5, rec0, woodPack(W_.raw, 0.16, hT)); for (const gb of [near.wood, mid.wood]) gb.dome(add(p, [0, 0.6 + hT * 0.5, 0]), 0.7 + k * 0.9, hT * 0.6, rec0, woodPack(W_.foliage, 1, 1), 8, 3); }
        else near.wood.dome(add(p, [0, 0.6, 0]), 0.5 + k * 0.4, 0.6, rec0, woodPack(W_.foliage, 1, 1), 7, 2);
      }
    }
  }
  if (!vol.flat || vol.customOnly) return;
  if (K.roofGarden > 0 && hh(vi, 60, 1) < K.roofGarden && x.THREE) { /* a roof garden: lawn, shrubs, trees */
    const area = Math.abs(vol.poly.reduce((s2, p, i) => { const q = vol.poly[(i + 1) % vol.poly.length]; return s2 + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const tris = x.THREE.ShapeUtils.triangulateShape(vol.poly.map(p => new x.THREE.Vector2(p[0], p[1])), []);
    for (const t of tris) { const q = t.map(i => [vol.poly[i][0], y + 0.28, vol.poly[i][1]]); for (const gb of [near.paving, mid.paving]) gb.poly(q, UP, q.map(p => [p[0], p[2]]), rec0, 7); }
    const FOL = woodPack(W_.foliage, 1, 1), n = Math.min(40, Math.round(area / 22));
    for (let k = 0; k < n; k++) {
      const a = (hh(vi, 61, k) - 0.5) * 2 * Math.max(0, P0.hl - 1.5), w = (hh(vi, 62, k) - 0.5) * 2 * Math.max(0, P0.hw - 1.5), t = hh(vi, 63, k);
      if (!inside(a, w, 1.2)) continue;
      const p = at(a, w, y + 0.28);
      if (t < 0.45) { const h = 2.5 + t * 6; near.wood.cyl(p, add(p, [0, h * 0.55, 0]), 0.1 + t * 0.15, 6, rec0, woodPack(W_.raw, 0.2, h)); for (const gb of [near.wood, mid.wood]) gb.dome(add(p, [0, h * 0.45, 0]), 1.0 + t * 2.4, h * 0.6, rec0, FOL, gb === near.wood ? 9 : 6, gb === near.wood ? 3 : 2); }
      else near.wood.dome(p, 0.5 + (t - 0.45), 0.7, rec0, FOL, 7, 2);
    }
  }
  if (K.solar > 0) { /* tilted panels in rows, facing the low sun */
    let count = 0;
    for (let a = -P0.hl + 1.6; a < P0.hl - 1.2 && count < 60; a += 2.0) for (let w = -P0.hw + 1.4; w < P0.hw - 1.0 && count < 60; w += 2.6) {
      if (hh(vi, Math.round(a * 3), Math.round(w * 3)) > K.solar || !inside(a, w, 1.0)) continue;
      count++;
      const c = at(a, w, y + 0.55), t = 0.45, dx = mul(A3, 0.85), dy = add(mul(W3, Math.cos(t) * 0.55), [0, Math.sin(t) * 0.55, 0]);
      const q = [sub(sub(c, dx), dy), add(sub(c, dy), dx), add(add(c, dx), dy), add(sub(c, dx), dy)], nrm = norm(cross(sub(q[1], q[0]), sub(q[3], q[0])));
      for (const gb of [near.glass, mid.glass]) gquad(gb, nrm[1] > 0 ? q : q.slice().reverse(), nrm[1] > 0 ? nrm : mul(nrm, -1), rec0, glassPack(0, 1.7, 1.1, G2.solar));
      near.metal.beam(at(a, w, y), sub(c, mul(dy, 0.6)), 0.03, 0.03, rec0, M_.rail);
      vbox(near.metal, add(c, [0, -0.05, 0]), mul(dx, 1.0), [0, 0.03, 0], mul(W3, 0.5), rec0, M2.dark);
    }
  }
  if (K.shafts > 0) for (let k = 0; k < Math.round(K.shafts); k++) {
    const a = (hh(vi, 81, k) - 0.5) * 2 * Math.max(0, P0.hl - 3), w = (hh(vi, 82, k) - 0.5) * 2 * Math.max(0, P0.hw - 3), s = 1.4 + hh(vi, 83, k) * 1.8, h = 3 + hh(vi, 84, k) * 7;
    if (!inside(a, w, s)) continue;
    const c = at(a, w, y + h / 2), round = hh(vi, 85, k) < 0.35;
    for (const gb of [near.masonry, mid.masonry, far.masonry]) {
      if (round) gb.cyl(at(a, w, y - 0.1), at(a, w, y + h), s, gb === near.masonry ? 16 : 8, rec0, MK.concrete, { caps: true });
      else vbox(gb, c, mul(A3, s), [0, h / 2, 0], mul(W3, s), rec0, MK.concrete);
    }
    if (round) near.metal.cyl(at(a, w, y + h - 1.2), at(a, w, y + h - 0.3), s + 0.05, 16, rec0, M2.dark, {});
    else vbox(near.metal, add(c, [0, h / 2 - 0.8, 0]), mul(A3, s + 0.04), [0, 0.45, 0], mul(W3, s + 0.04), rec0, M2.dark);
  }
  if (K.greebles > 0) for (let k = 0; k < Math.round(K.greebles * 5); k++) {
    const a = (hh(vi, 91, k) - 0.5) * 2 * Math.max(0, P0.hl - 2), w = (hh(vi, 92, k) - 0.5) * 2 * Math.max(0, P0.hw - 2), t = hh(vi, 93, k);
    if (!inside(a, w, 1.4)) continue;
    if (t < 0.4) { const r = 0.6 + t * 1.2; near.metal.cyl(at(a - 1.2, w, y + r + 0.3), at(a + 1.2, w, y + r + 0.3), r, 12, rec0, M2.white, { caps: true }); for (const s of [-0.8, 0.8]) vbox(near.metal, at(a + s, w, y + 0.2), mul(A3, 0.1), [0, 0.2, 0], mul(W3, r * 0.8), rec0, M2.dark); }
    else vbox(near.metal, at(a, w, y + 0.5), mul(A3, 0.7 + t * 0.6), [0, 0.5, 0], mul(W3, 0.5), rec0, t < 0.7 ? M_.ac : M2.dark);
  }
  if (K.waterTanks > 0 && vol.flat && hh(vi, 97, 1) < K.waterTanks) { /* water tanks on little stands (painted fibreglass) */
    const n = 1 + Math.floor(hh(vi, 97, 2) * 2);
    for (let k = 0; k < n; k++) { const a = (hh(vi, 97, 3 + k) - 0.5) * Math.max(0, P0.hl * 2 - 3), w = (hh(vi, 97, 6 + k) - 0.5) * Math.max(0, P0.hw * 2 - 3); if (!inside(a, w, 1.0)) continue; const p = at(a, w);
      for (const gb of [near, mid]) { vbox(gb.masonry, add(p, [0, 0.25, 0]), mul(A3, 0.75), [0, 0.25, 0], mul(W3, 0.75), rec0, 2); gb.wood.cyl(add(p, [0, 0.5, 0]), add(p, [0, 1.6, 0]), 0.7, 12, rec0, woodPack(W_.fabric, 1, 1), { caps: true }); } }
  }
  if (K.rebar > 0 && vol.flat && hh(vi, 98, 1) < K.rebar) { /* rebar at the corners, waiting for another floor */
    for (const [sa, sw] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = at(sa * (P0.hl - 0.3), sw * (P0.hw - 0.3)); for (let k = 0; k < 4; k++) near.metal.cyl(add(p, [(k % 2) * 0.12, 0, (k >> 1) * 0.12]), add(p, [(k % 2) * 0.12 + 0.05, 1.1 + hh(vi, k, 99) * 0.5, (k >> 1) * 0.12]), 0.012, 3, rec0, M_.rail, {}); }
  }
  if (K.antennas > 0 && hh(vi, 95, 1) < K.antennas) {
    const nA = 1 + Math.floor(hh(vi, 95, 2) * 3);
    for (let k = 0; k < nA; k++) {
      const a = (hh(vi, 96, k) - 0.5) * 1.6 * Math.max(0, P0.hl - 1.5), w = (hh(vi, 97, k) - 0.5) * 1.6 * Math.max(0, P0.hw - 1.5), h = 2.5 + hh(vi, 98, k) * 5;
      const b = at(a, w), tip = at(a, w, y + h);
      for (const gb of [near.metal, mid.metal]) gb.cyl(b, tip, 0.05, 6, rec0, M2.white, { r1: 0.02 });
      for (let j = 1; j < 3; j++) near.metal.beam(at(a - 0.5, w, y + h * j / 3), at(a + 0.5, w, y + h * j / 3), 0.015, 0.015, rec0, M2.white);
      vbox(near.glass, add(tip, [0, 0.05, 0]), [0.06, 0, 0], [0, 0.06, 0], [0, 0, 0.06], rec0, strip(4, 0.1, 0.1));
      if (k === 0) dish(near.metal, at(a + 0.9, w, y + 1.2), norm([P0.aw[0] + 0.3, 0.7, P0.aw[1]]), 0.5 + hh(vi, 99, k) * 0.5, rec0, 12);
    }
  }
}

// a parabolic dish facing D: white front, dark back, a feed on three struts
function dish(gb, c, D, R, rec, seg = 20) {
  const f = R * 0.55, prof = []; for (let i = 0; i <= 5; i++) { const r = R * i / 5; prof.push([r, r * r / (4 * f)]); }
  const A = norm(D), X = norm(Math.abs(A[1]) > 0.9 ? cross(A, [0, 0, 1]) : cross(A, UP)), Y = cross(A, X);
  const rings = prof.map(([r, y]) => ring(add(c, mul(A, y)), X, Y, Math.max(r, 1e-3), Math.max(r, 1e-3), seg));
  loft(gb, rings, rec, M2.white, { orient: () => A }); loft(gb, rings.map(rg => rg.map(p => sub(p, mul(A, 0.04)))), rec, M2.dark, { orient: () => mul(A, -1) });
  const feed = add(c, mul(A, f));
  for (let k = 0; k < 3; k++) { const an = k * 2 * Math.PI / 3, rim = add(add(c, mul(A, R * R / (4 * f))), add(mul(X, Math.cos(an) * R * 0.95), mul(Y, Math.sin(an) * R * 0.95))); gb.beam(rim, feed, R * 0.015 + 0.01, R * 0.015 + 0.01, rec, M2.white); }
  gb.cyl(sub(feed, mul(A, R * 0.08)), add(feed, mul(A, R * 0.04)), R * 0.06 + 0.03, 8, rec, M2.dark, { caps: true });
}

// ---- recipes ---------------------------------------------------------------------------------------------------------
export const SCIFI_RECIPES = ['ship', 'hangar', 'pad', 'ctower', 'domehab', 'mast', 'cooling', 'reactor', 'containers', 'organic', 'skybridge'];
export function scifiRecipe(v, x) {
  const { out, rec0, hh, K, c, rB, frontN, P0, hue, hero, facades, colours, R, tp } = x;
  const near = out[0], mid = out[1], far = out[2], y0 = v.y0, fD = [frontN[0], 0, frontN[1]];
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]];
  const C3 = [c[0], y0, c[1]];
  const railRing = (gb, cc, r, yy, n, h = 1.0, gap = null) => {
    const P2 = k => [cc[0] + Math.cos(k * 2 * Math.PI / n) * r, yy, cc[2] + Math.sin(k * 2 * Math.PI / n) * r];
    for (let k = 0; k < n; k++) {
      const a = k * 2 * Math.PI / n; if (gap && Math.abs(Math.atan2(Math.sin(a - gap), Math.cos(a - gap))) < 0.35) continue;
      const p = P2(k), q = P2(k + 1); gb.cyl(p, add(p, [0, h, 0]), 0.025, 4, rec0, M_.rail); gb.beam(add(p, [0, h, 0]), add(q, [0, h, 0]), 0.025, 0.025, rec0, M_.rail); gb.beam(add(p, [0, h / 2, 0]), add(q, [0, h / 2, 0]), 0.015, 0.015, rec0, M_.rail);
    }
  };
  const stair = (gb, p0, dir, rise, w, rec = rec0) => { /* a straight stair flight in metal, rails both sides */
    const n = Math.max(2, Math.round(rise / 0.19)), run = n * 0.27, side = norm(cross(UP, dir));
    for (let i = 0; i < n; i++) { const p = add(p0, add(mul(dir, (i + 0.5) * 0.27), [0, (i + 1) * rise / n - 0.03, 0])); gb.box(p, mul(dir, 0.135), [0, 0.025, 0], mul(side, w / 2), rec, M2.dark, uvAuto, null); }
    for (const s of [-1, 1]) {
      const a = add(p0, mul(side, s * w / 2)), b = add(a, add(mul(dir, run), [0, rise, 0]));
      gb.beam(a, b, 0.03, 0.12, rec, M2.dark, undefined, side); gb.beam(add(a, [0, 1.0, 0]), add(b, [0, 1.0, 0]), 0.022, 0.022, rec, M_.rail);
      for (let t = 0; t <= 1.001; t += 0.5) { const q = lerp(a, b, t); gb.cyl(q, add(q, [0, 1.0, 0]), 0.02, 4, rec, M_.rail); }
    }
    return add(p0, add(mul(dir, run), [0, rise, 0]));
  };
  const lamp = (gb, p, s = 0.12, hueI = 3) => vbox(gb, p, [s, 0, 0], [0, s, 0], [0, 0, s], rec0, strip(hueI, s * 2, s * 2));

  if (v.recipe === 'ship') {
    // a landed ship: a lofted hull (superellipse sections, tail → nose), engines with glowing nozzles, a canopy band,
    // swept wings and a dorsal fin, three or four legs on pads, a boarding ramp with hazard edges, scorched tail
    const Lh = P0.hl * 0.92, Wh = Math.min(P0.hw * 0.62, Lh * 0.42), dirS = hh(1, 1, 1) < 0.5 ? 1 : -1, AX = mul(A3, dirS), SX = norm(cross(UP, AX));
    const legH = kv(K, 'legs', 1.6 + hh(2, 2, 2) * 1.6), Hh = Wh * kv(K, 'hull', 0.55 + hh(3, 3, 3) * 0.25), e = kv(K, 'boxy', 2.2 + hh(4, 4, 4) * 1.6), nose = kv(K, 'nose', 0.22 + hh(5, 5, 5) * 0.2);
    const prof = t => { /* half width, half height, centre lift at t (0 tail .. 1 nose) */
      const body = Math.pow(Math.sin(Math.PI * clamp(0.12 + 0.88 * t, 0, 1)), 0.35), tipT = smooth(1 - nose, 1, t);
      return [Wh * body * (1 - 0.92 * tipT) * (0.85 + 0.15 * smooth(0, 0.3, t)), Hh * body * (1 - 0.85 * tipT), Hh * 0.15 * tipT];
    };
    const sec = (t, m) => { const [w, h, lift] = prof(t), o = add(add(C3, mul(AX, (t - 0.5) * 2 * Lh)), [0, legH + Hh + lift, 0]); return ring(o, SX, UP, w, h, m, e, 0); };
    const scorchK = t => MK.panels + 0.45 * smooth(0.35, 0.0, t);
    for (const [gb, nS, m] of [[near.masonry, 22, 24], [mid.masonry, 10, 12], [far.masonry, 6, 8]]) {
      const rings = []; for (let i = 0; i <= nS; i++) rings.push(sec(0.02 + 0.98 * i / nS, m));
      loft(gb, rings, rec0, (i) => (gb === far.masonry ? MK.panels : scorchK(i / nS)));
      gb.poly(rings[0].slice().reverse(), mul(AX, -1), rings[0].slice().reverse().map(p => [dot(p, SX), p[1]]), rec0, MK.panels + 0.4);
      // nose tip cap
      const last = rings.at(-1), tip = add(mul(last.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / last.length), mul(AX, 0.4));
      for (let j = 0; j < last.length; j++) gb.poly([last[j], last[(j + 1) % last.length], tip], norm(add(AX, norm(sub(last[j], tip)))), [[0, 0], [1, 0], [0.5, 1]], rec0, MK.panels);
    }
    // canopy: a glass band over the forward hull
    {
      const rings = []; for (let i = 0; i <= 6; i++) { const t = 0.7 + 0.2 * i / 6, [w, h, lift] = prof(t), o = add(add(C3, mul(AX, (t - 0.5) * 2 * Lh)), [0, legH + Hh + lift, 0]); rings.push(ring(o, SX, UP, w * 1.015, h * 1.015, 24, e, 0).slice(3, 10)); }
      for (const gb of [near.glass, mid.glass]) loft(gb, rings.map(r => r.map(p => p)), rec0, glassPack(0.3, 3, 1.2, G_.plain), { open: true, orient: (i, j, p) => sub(p, add(add(C3, mul(AX, (0.7 + 0.2 * i / 6 - 0.5) * 2 * Lh)), [0, legH + Hh, 0])) });
    }
    // engines at the tail
    const nE = 2 + Math.floor(hh(6, 6, 6) * 2), tail = add(C3, add(mul(AX, -Lh * 0.96), [0, legH + Hh, 0]));
    for (let k = 0; k < nE; k++) {
      const off = nE === 1 ? 0 : (k / (nE - 1) - 0.5) * Wh * 1.1, ey = (k % 2 ? 0.25 : -0.2) * Hh, cE = add(add(tail, mul(SX, off)), [0, ey, 0]), rE = Math.min(Wh * 0.32, Hh * 0.45);
      const bell = [[rE, -rE * 1.8], [rE * 0.85, -rE * 1.2], [rE * 0.62, -0.4], [rE * 0.55, 0]];
      for (const [gb, sg] of [[near.metal, 18], [mid.metal, 8]]) { lathe(gb, cE, bell, sg, rec0, M2.dark, { axis: AX }); lathe(gb, cE, bell.map(([r, yy]) => [r * 0.94, yy]), sg, rec0, M2.dark, { axis: AX, inside: true }); }
      for (const gb of [near.glass, mid.glass]) lathe(gb, add(cE, mul(AX, -0.5)), [[rE * 0.58, 0.15], [0.001, 0]], 12, rec0, strip(hh(7, 7, 7) < 0.5 ? 0 : 2, 1, 1), { axis: mul(AX, -1) });
    }
    // wings and fin
    const wingY = legH + Hh * (0.75 + hh(8, 8, 8) * 0.4), span = Wh * (1.2 + hh(9, 9, 9) * 0.9), chord = Lh * 0.7, sweep = 0.55 + hh(10, 10, 10) * 0.4;
    for (const s of [-1, 1]) {
      const o = add(add(C3, mul(AX, -Lh * 0.15)), [0, wingY, 0]), X = AX, Y = mul(SX, s);
      const pts = [[-chord * 0.5, Wh * 0.6], [chord * 0.45, Wh * 0.6], [chord * 0.45 - span * sweep, Wh * 0.6 + span], [-chord * 0.5 - span * sweep * 0.3, Wh * 0.6 + span * 0.95]];
      const ptsCCW = s > 0 ? pts : pts.slice().reverse();
      for (const gb of [near.masonry, mid.masonry, far.masonry]) slab(gb, o, X, Y, ptsCCW, 0.25, rec0, MK.panels);
      const tipP = add(o, add(mul(X, (pts[2][0] + pts[3][0]) / 2), mul(Y, Wh * 0.6 + span)));
      lamp(near.glass, tipP, 0.14, s > 0 ? 5 : 4);
    }
    {
      const o = add(add(C3, mul(AX, -Lh * 0.6)), [0, legH + Hh * 1.7, 0]), fh = Hh * (0.8 + hh(11, 11, 11) * 0.8);
      for (const gb of [near.masonry, mid.masonry]) slab(gb, o, AX, UP, [[-Lh * 0.32, -0.5], [Lh * 0.18, -0.5], [-Lh * 0.12, fh], [-Lh * 0.36, fh]], 0.22, rec0, MK.panels);
      lamp(near.glass, add(o, add(mul(AX, -Lh * 0.24), [0, fh + 0.1, 0])), 0.12, 4);
    }
    // landing legs
    const nL = hh(12, 12, 12) < 0.5 ? 3 : 4, feet = nL === 3 ? [[0.6, 0], [-0.55, 1], [-0.55, -1]] : [[0.5, 1], [0.5, -1], [-0.55, 1], [-0.55, -1]];
    for (const [ta, ts] of feet) {
      const hip = add(add(C3, add(mul(AX, ta * Lh * (ts === 0 ? 1 : 0.95)), mul(SX, ts * Wh * 0.55))), [0, legH + Hh * 0.4, 0]);
      const foot = add(add(C3, add(mul(AX, ta * Lh * 1.02), mul(SX, ts * Wh * 1.0))), [0, 0.12, 0]), knee = add(lerp(hip, foot, 0.55), add(mul(SX, ts * 0.5), [0, 0.6, 0]));
      for (const gb of [near.metal, mid.metal]) { gb.beam(hip, knee, 0.16, 0.16, rec0, M2.white); gb.beam(knee, foot, 0.12, 0.12, rec0, M2.white); }
      near.metal.cyl(lerp(hip, knee, 0.3), lerp(knee, foot, 0.7), 0.06, 8, rec0, M_.rail, {});
      for (const gb of [near.metal, mid.metal]) gb.cyl(add(foot, [0, -0.12, 0]), add(foot, [0, 0.1, 0]), 0.75, gb === near.metal ? 14 : 8, rec0, M2.dark, { caps: true, r1: 0.6 });
      near.metal.cyl(knee, add(knee, [0, -0.2, 0]), 0.2, 8, rec0, M2.hazard, { caps: true });
    }
    // boarding ramp from the belly, hazard-edged, with a lit doorway
    {
      const bellyY = legH + Hh * 0.55, a = add(add(C3, mul(AX, -Lh * 0.25)), [0, bellyY, 0]), b = add(add(C3, mul(AX, -Lh * 0.25)), mul(SX, Wh + legH * 1.6)), rw = 1.4;
      const dir = norm(sub(b, a)), side = norm(cross(UP, [dir[0], 0, dir[2]])), mid3 = lerp(a, b, 0.5), L2 = len(sub(b, a));
      const up2 = norm(cross(dir, side));
      for (const gb of [near.metal, mid.metal]) gb.box(mid3, mul(dir, L2 / 2), mul(up2, 0.06), mul(side, rw), rec0, M2.dark, uvAuto, null);
      for (const s of [-1, 1]) near.metal.beam(add(add(a, mul(side, s * rw)), mul(up2, 0.1)), add(add(b, mul(side, s * rw)), mul(up2, 0.1)), 0.05, 0.08, rec0, M2.hazard);
      const dc = add(add(C3, mul(AX, -Lh * 0.25)), add(mul(SX, prof(0.37)[0] * 0.9), [0, bellyY + 1.0, 0]));
      vbox(near.glass, dc, mul(AX, 0.75), [0, 1.0, 0], mul(SX, 0.05), rec0, glassPack(0.4, 1.5, 2, G_.lamp));
    }
    // hull greebles and running lights
    const ng = hero ? 40 : 18;
    for (let k = 0; k < ng; k++) {
      const t = 0.12 + hh(13, k, 1) * 0.6, an = (hh(13, k, 2) - 0.5) * 1.6, [w, h, lift] = prof(t), o = add(add(C3, mul(AX, (t - 0.5) * 2 * Lh)), [0, legH + Hh + lift, 0]);
      const p = add(o, add(mul(SX, Math.sin(an) * w * 0.9), [0, Math.cos(an) * h * 0.97, 0])), nn = norm(add(mul(SX, Math.sin(an) / w), [0, Math.cos(an) / h, 0]));
      const s = 0.15 + hh(13, k, 3) * 0.45; near.metal.box(add(p, mul(nn, s * 0.3)), mul(AX, s * 1.4), mul(nn, s * 0.3), mul(norm(cross(nn, AX)), s * 0.8), rec0, k % 3 ? M2.dark : M2.white, uvAuto, null);
    }
    for (const s of [-1, 1]) for (const gb of [near.glass, mid.glass]) {
      const rings = []; for (let i = 0; i <= 8; i++) { const t = 0.2 + 0.5 * i / 8, [w, , lift] = prof(t); rings.push([add(add(add(C3, mul(AX, (t - 0.5) * 2 * Lh)), [0, legH + Hh + lift, 0]), mul(SX, s * w * 1.01))]); }
      for (let i = 0; i < 8; i++) gb.beam(rings[i][0], rings[i + 1][0], 0.035, 0.035, rec0, strip(3, 0.1, 0.07));
    }
    near.metal.cyl(add(C3, [0, legH + Hh * 2 + 0.1, 0]), add(C3, [0, legH + Hh * 2 + 2.6, 0]), 0.03, 4, rec0, M2.white, { r1: 0.01 });
  } else if (v.recipe === 'hangar') {
    // a barrel-vault hangar: ribbed shell on a short wall, portal ribs, huge sliding doors one leaf open, lit header
    const Lh = P0.hl, Wh = P0.hw, rise = Wh * kv(K, 'rise', 0.62 + hh(1, 2, 3) * 0.2), wallH = kv(K, 'wallHeight', 1.0 + hh(2, 3, 4) * 1.2), fs = Math.sign(dot(fD, A3)) || 1, AX = mul(A3, fs), SX = W3;
    const nA = 14;
    const arc = (a, yo = 0, r = 1) => { const pts = []; for (let i = 0; i <= nA; i++) { const th = Math.PI * i / nA; pts.push(add(add(C3, mul(AX, a)), add(mul(SX, Math.cos(th) * Wh * r), [0, wallH + Math.sin(th) * rise * r + yo, 0]))); } return [add(add(C3, mul(AX, a)), add(mul(SX, Wh * r), [0, -0.2, 0])), ...pts, add(add(C3, mul(AX, a)), add(mul(SX, -Wh * r), [0, -0.2, 0]))]; };
    for (const [gb, n] of [[near.masonry, 1], [mid.masonry, 1], [far.masonry, 1]]) {
      void n; const r0 = arc(-Lh), r1 = arc(Lh);
      const rings = [r0, r1];
      loft(gb, rings, rec0, MK.ribbed, { open: true, swap: true, orient: (i, j, p) => sub(p, add(add(C3, mul(AX, i ? Lh : -Lh)), [0, wallH * 0.5, 0])) });
      if (gb !== far.masonry) loft(gb, rings.map(r => r.map(p => add(p, mul(norm(sub(add(add(C3, mul(AX, dot(sub(p, C3), AX))), [0, wallH * 0.5, 0]), p)), 0.15)))), rec0, 6, { open: true, swap: true, flip: true, orient: (i, j, p) => sub(p, add(add(C3, mul(AX, i ? Lh : -Lh)), [0, wallH * 0.5, 0])) });
    }
    // end walls: the back one solid with a personnel door, the front framed round a door opening
    const doorW = Math.min(Wh * 2 - 2.5, 6 + hh(4, 4, 4) * 12), doorH = Math.min(wallH + rise * 0.82, 6 + hh(5, 5, 5) * 3);
    const endWall = (a, front) => {
      const pts = arc(a).slice(1, -1), cE = add(add(C3, mul(AX, a)), [0, 0, 0]), nn = mul(AX, front ? 1 : -1);
      const bottom = [add(cE, mul(SX, -Wh)), add(cE, mul(SX, Wh))];
      if (!front) { for (const gb of [near.masonry, mid.masonry, far.masonry]) gb.poly([bottom[1], ...pts, bottom[0]].map(p => add(p, [0, 0, 0])), nn, [bottom[1], ...pts, bottom[0]].map(p => [dot(p, SX), p[1]]), rec0, MK.ribbed); return; }
      const dl = -doorW / 2, dr = doorW / 2, P2 = (s, yy) => add(add(cE, mul(SX, s)), [0, yy, 0]);
      for (const gb of [near.masonry, mid.masonry, far.masonry]) {
        const above = pts.filter(p => p[1] - y0 > doorH + 0.05);
        const yAt = s => { for (let i = 0; i < pts.length - 1; i++) { const sa = dot(sub(pts[i], cE), SX), sb = dot(sub(pts[i + 1], cE), SX); if ((sa - s) * (sb - s) <= 0) return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (s - sa) / ((sb - sa) || 1); } return y0 + wallH; };
        const panel = q => gb.poly(q, nn, q.map(p => [dot(p, SX), p[1]]), rec0, MK.ribbed);
        if (gb === far.masonry) { gb.poly([P2(Wh, 0), ...pts, P2(-Wh, 0)], nn, [P2(Wh, 0), ...pts, P2(-Wh, 0)].map(p => [dot(p, SX), p[1]]), rec0, MK.ribbed); continue; }
        const sideR = [P2(dr, 0), P2(Wh, 0), ...pts.filter(p => dot(sub(p, cE), SX) > dr), P2(dr, yAt(dr) - y0)], sideL = [P2(-Wh, 0), P2(dl, 0), P2(dl, yAt(dl) - y0), ...pts.filter(p => dot(sub(p, cE), SX) < dl)];
        panel(sideR); panel(sideL);
        const top = [P2(dl, doorH), P2(dr, doorH), P2(dr, yAt(dr) - y0), ...above.filter(p => dot(sub(p, cE), SX) < dr && dot(sub(p, cE), SX) > dl), P2(dl, yAt(dl) - y0)];
        if (yAt(0) - y0 > doorH + 0.1) panel(top);
      }
      // door leaves on a track: one slid behind its neighbour
      const nLf = Math.max(2, Math.round(doorW / 4)), lw = doorW / nLf, open = Math.floor(hh(6, 6, 6) * nLf);
      for (let k = 0; k < nLf; k++) {
        const sc = dl + (k + 0.5) * lw + (k === open ? lw * 0.95 * (k < nLf - 1 ? 1 : -1) : 0), dz = k === open ? 0.55 : 0.25 + (k % 2) * 0.18;
        const cL = add(P2(sc, doorH / 2 - 0.05), mul(AX, dz));
        for (const gb of [near.masonry, mid.masonry]) gb.box(cL, mul(SX, lw / 2 - 0.02), [0, doorH / 2 - 0.05, 0], mul(AX, 0.08), rec0, MK.ribbed, uvAuto, null);
        near.metal.box(add(P2(sc, 0.25), mul(AX, dz)), mul(SX, lw / 2 - 0.02), [0, 0.22, 0], mul(AX, 0.1), rec0, M2.hazard, uvAuto, null);
      }
      // dark interior through the open leaf, header with lights, the track
      for (const gb of [near.masonry, mid.masonry]) gb.poly([P2(dl, 0.02), P2(dr, 0.02), add(P2(dr, 0.02), mul(AX, -Lh * 1.9)), add(P2(dl, 0.02), mul(AX, -Lh * 1.9))].reverse(), UP, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, 6);
      near.metal.box(add(P2(0, doorH + 0.25), mul(AX, 0.45)), mul(SX, doorW / 2 + lw), [0, 0.2, 0], mul(AX, 0.3), rec0, M2.dark, uvAuto, null);
      for (let s = dl + 1; s < dr; s += 2.5) lamp(near.glass, add(P2(s, doorH + 0.02), mul(AX, 0.5)), 0.1, 3);
      for (const s of [dl - 0.15, dr + 0.15]) near.metal.box(add(P2(s, doorH / 2), mul(AX, 0.1)), mul(SX, 0.12), [0, doorH / 2, 0], mul(AX, 0.12), rec0, M2.hazard, uvAuto, null);
      near.glass.box(add(P2(0, doorH + 0.55), mul(AX, 0.32)), mul(SX, doorW / 2), [0, 0.05, 0], mul(AX, 0.05), rec0, strip(hue, doorW, 0.1), () => [0.5, 0.5], null);
      // personnel door beside the big one
      const pd = dr + 1.6 < Wh - 0.6 ? dr + 1.3 : dl - 1.3;
      near.metal.box(add(P2(pd, 1.05), mul(AX, 0.06)), mul(SX, 0.5), [0, 1.05, 0], mul(AX, 0.05), rec0, M2.dark, uvAuto, null);
      lamp(near.glass, add(P2(pd, 2.35), mul(AX, 0.1)), 0.08, 3);
    };
    endWall(Lh, true); endWall(-Lh, false);
    // portal ribs every 5 m and a ridge vent
    for (let a = -Lh; a <= Lh + 0.01; a += (2 * Lh) / Math.max(2, Math.round(2 * Lh / 5))) {
      const pts = arc(a, 0.12, 1.008).slice(1, -1);
      for (let i = 0; i < pts.length - 1; i++) near.metal.beam(pts[i], pts[i + 1], 0.12, 0.1, rec0, M2.dark, undefined, AX);
    }
    for (const gb of [near.metal, mid.metal]) gb.box(add(C3, [0, wallH + rise + 0.25, 0]), mul(AX, Lh * 0.8), [0, 0.25, 0], mul(SX, 0.5), rec0, M2.dark, uvAuto, null);
    for (let a = -Lh * 0.7; a < Lh * 0.7; a += 4) lamp(near.glass, add(C3, add(mul(AX, a), [0, wallH + rise + 0.55, 0])), 0.06, 4);
  } else if (v.recipe === 'pad' || v.recipe === 'ctower') {
    const Rp = Math.min(P0.hl, P0.hw) * 0.98;
    if (v.recipe === 'pad') {
      const Hd = kv(K, 'deckHeight', 1.2 + hh(1, 1, 2) * 2.6), n = 40, top = y0 + Hd, deck = [];
      for (let k = 0; k < n; k++) { const a = -k * 2 * Math.PI / n; deck.push([c[0] + Math.cos(a) * Rp, top, c[1] + Math.sin(a) * Rp]); }
      const kindPad = 11 + Math.min(0.45, Rp / 100);
      for (const gb of [near.paving, mid.paving, far.paving]) gb.poly(deck, UP, deck.map(p => [p[0] - c[0], p[2] - c[1]]), rec0, kindPad);
      for (const gb of [near.masonry, mid.masonry, far.masonry]) lathe(gb, [c[0], y0 - 0.5, c[1]], [[Rp, 0], [Rp, Hd + 0.5]], gb === far.masonry ? 16 : n, rec0, MK.concrete);
      const gap = Math.atan2(fD[2], fD[0]);
      railRing(near.metal, [c[0], top, c[1]], Rp - 0.15, top, 48, 1.0, gap);
      for (let k = 0; k < 24; k++) { const a = k * 2 * Math.PI / 24; for (const gb of [near.glass, mid.glass]) vbox(gb, [c[0] + Math.cos(a) * (Rp - 0.4), top + 0.06, c[1] + Math.sin(a) * (Rp - 0.4)], [0.12, 0, 0], [0, 0.06, 0], [0, 0, 0.12], rec0, strip(k % 2 ? 2 : 5, 0.2, 0.1)); }
      const sp = [c[0] + Math.cos(gap) * Rp, y0, c[1] + Math.sin(gap) * Rp];
      stair(near.metal, add(sp, mul(fD, Hd / 0.19 * 0.27)), mul(fD, -1), Hd, 2.2);
      for (let k = 0; k < 3; k++) {
        const a = gap + Math.PI * (0.55 + k * 0.45), b = [c[0] + Math.cos(a) * (Rp + 1.2), y0, c[1] + Math.sin(a) * (Rp + 1.2)], h = 10 + hh(2, k, 3) * 6;
        for (const gb of [near.metal, mid.metal]) gb.cyl(b, add(b, [0, h, 0]), 0.16, 8, rec0, M2.white, { r1: 0.1 });
        const hd = add(b, [0, h, 0]), toC = norm([c[0] - b[0], 0, c[1] - b[2]]);
        near.metal.box(add(hd, mul(toC, 0.3)), mul(toC, 0.25), [0, 0.35, 0], mul(norm(cross(UP, toC)), 0.6), rec0, M2.dark, uvAuto, null);
        vbox(near.glass, add(hd, mul(toC, 0.56)), mul(toC, 0.02), [0, 0.3, 0], mul(norm(cross(UP, toC)), 0.55), rec0, glassPack(0.3, 1, 0.6, G_.lamp));
        lamp(near.glass, add(hd, [0, 0.5, 0]), 0.08, 4);
      }
      const fa = gap + Math.PI * 0.8, fp = [c[0] + Math.cos(fa) * (Rp + 2.5), y0, c[1] + Math.sin(fa) * (Rp + 2.5)];
      for (const gb of [near.metal, mid.metal]) gb.cyl(add(fp, [-1.2, 1.1, 0]), add(fp, [1.2, 1.1, 0]), 1.0, 14, rec0, M2.white, { caps: true });
      near.metal.cyl(add(fp, [0, 2.0, 0]), add([c[0] + Math.cos(fa) * (Rp - 0.5), top + 0.3, c[1] + Math.sin(fa) * (Rp - 0.5)], [0, 0, 0]), 0.12, 6, rec0, M2.hazard, {});
      for (const s of [-0.8, 0.8]) vbox(near.metal, add(fp, [s, 0.3, 0]), [0.1, 0.3, 0], [0, 0, 0], [0, 0, 0.8], rec0, M2.dark);
    } else {
      // control tower: a shaft, a gallery, a flared glazed cab that leans out, a roof with radar and antennas
      const Ht = 18 + hh(1, 2, 2) * 14, rs = Math.min(Rp * 0.45, 3.2), rc0 = rs * 1.25, rc1 = rs * 1.75, cabH = 3.6, nS = 12;
      for (const [gb, sg] of [[near.masonry, 24], [mid.masonry, 12], [far.masonry, 8]]) lathe(gb, [c[0], y0 - 0.3, c[1]], [[rs * 1.25, 0], [rs * 1.25, 3.5], [rs, 4.2], [rs, Ht + 0.3]], sg, rec0, MK.composite);
      // window slits up the shaft and a lift-core strip light
      for (let y = 6; y < Ht - 2; y += 3.2) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, p = [c[0] + Math.cos(a) * (rs + 0.01), y0 + y, c[1] + Math.sin(a) * (rs + 0.01)], nr = [Math.cos(a), 0, Math.sin(a)], tg = [-Math.sin(a), 0, Math.cos(a)]; gquad(near.glass, [add(add(p, mul(tg, -0.4)), [0, 0, 0]), add(p, mul(tg, 0.4)), add(add(p, mul(tg, 0.4)), [0, 1.4, 0]), add(add(p, mul(tg, -0.4)), [0, 1.4, 0])], nr, rec0, glassPack(hh(y, k, 1), 0.8, 1.4, G_.glass)); }
      const yG = y0 + Ht;
      for (const gb of [near.masonry, mid.masonry]) lathe(gb, [c[0], yG - 0.2, c[1]], [[rs, -1.2], [rc0 + 1.2, -0.05], [rc0 + 1.2, 0.25], [rc0, 0.3]], gb === near.masonry ? 24 : 12, rec0, MK.composite);
      railRing(near.metal, [c[0], yG, c[1]], rc0 + 1.1, yG + 0.25, 40, 1.0);
      const ring0 = [], ring1 = [];
      for (let k = 0; k < nS; k++) { const a = -k * 2 * Math.PI / nS; ring0.push([c[0] + Math.cos(a) * rc0, yG + 0.3, c[1] + Math.sin(a) * rc0]); ring1.push([c[0] + Math.cos(a) * rc1, yG + 0.3 + cabH, c[1] + Math.sin(a) * rc1]); }
      for (let k = 0; k < nS; k++) {
        const j = (k + 1) % nS, q = [ring0[j], ring0[k], ring1[k], ring1[j]], nr = norm(cross(sub(q[1], q[0]), sub(q[3], q[0])));
        const out2 = dot(nr, sub(q[0], [c[0], q[0][1], c[1]])) > 0 ? nr : mul(nr, -1);
        for (const gb of [near.glass, mid.glass]) gb.poly(q, out2, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(k, 9, 9), Math.min(3.15, len(sub(q[0], q[1]))), cabH, G_.glass));
        near.metal.beam(ring0[k], ring1[k], 0.06, 0.06, rec0, M2.dark);
      }
      for (const gb of [near.masonry, mid.masonry]) { lathe(gb, [c[0], yG + 0.3 + cabH, c[1]], [[0.01, 0], [rc1 + 0.4, 0], [rc1 + 0.4, 0.6], [rc1 * 0.6, 0.9], [0.01, 0.95]], gb === near.masonry ? 24 : 12, rec0, MK.composite); }
      const yr = yG + cabH + 1.3;
      near.metal.cyl([c[0], yr - 0.1, c[1]], [c[0], yr + 0.9, c[1]], 0.25, 8, rec0, M2.white, { caps: true });
      near.metal.box([c[0], yr + 1.1, c[1]], [1.6, 0, 0], [0, 0.25, 0], [0, 0, 0.1], rec0, M2.white, uvAuto, null);
      for (const s of [-1, 1]) { near.metal.cyl([c[0] + s * 1.0, yr - 0.1, c[1] + 0.6], [c[0] + s * 1.0, yr + 3.5, c[1] + 0.6], 0.04, 4, rec0, M2.white, { r1: 0.015 }); lamp(near.glass, [c[0] + s * 1.0, yr + 3.55, c[1] + 0.6], 0.07, 4); }
      for (const gb of [near.glass, mid.glass]) gb.box([c[0], yG + 0.32 + cabH + 0.45, c[1]], [rc1 + 0.42, 0, 0], [0, 0.05, 0], [0, 0, rc1 + 0.42], rec0, strip(hue, 1, 0.1), () => [0.5, 0.5], ['-y', '+y']);
      // a base block with an airlock
      const bd = mul(fD, rs * 1.25 + 1.4);
      for (const gb of [near.masonry, mid.masonry]) gb.box(add(add(C3, bd), [0, 1.4, 0]), mul(fD, 1.4), [0, 1.4, 0], mul(norm(cross(UP, fD)), 2.2), rec0, MK.panels, uvAuto, null);
      near.metal.box(add(add(C3, mul(fD, rs * 1.25 + 2.85)), [0, 1.15, 0]), mul(fD, 0.05), [0, 1.1, 0], mul(norm(cross(UP, fD)), 0.7), rec0, M2.hazard, uvAuto, null);
      near.metal.box(add(add(C3, mul(fD, rs * 1.25 + 2.9)), [0, 1.1, 0]), mul(fD, 0.05), [0, 1.0, 0], mul(norm(cross(UP, fD)), 0.55), rec0, M2.dark, uvAuto, null);
    }
  } else if (v.recipe === 'domehab') {
    // a geodesic dome on a ring wall, glazed over gardens, an airlock tunnel to the front
    const Rd = Math.min(P0.hl, P0.hw) * 0.95, wallH = kv(K, 'wallHeight', 1.2), cD = add(C3, [0, wallH, 0]);
    for (const [gb, sg] of [[near.masonry, 40], [mid.masonry, 20], [far.masonry, 12]]) lathe(gb, [c[0], y0 - 0.3, c[1]], [[Rd * 0.995, 0], [Rd * 0.995, wallH + 0.3]], sg, rec0, MK.panels);
    const tris = geodesic(cD, Rd, hero ? 5 : 4), edges = new Map();
    for (const T of tris) {
      const n2 = norm(cross(sub(T[1], T[0]), sub(T[2], T[0]))), nOut = dot(n2, sub(T[0], cD)) > 0 ? n2 : mul(n2, -1);
      const w = len(sub(T[1], T[0]));
      for (const gb of [near.glass, mid.glass]) tri3(gb, T, nOut, rec0, glassPack(0.5, Math.min(3.15, w), Math.min(3.15, w), G2.canopy));
      for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], key = [a, b].map(p => p.map(z => Math.round(z * 100)).join(',')).sort().join('|'); if (!edges.has(key)) edges.set(key, [a, b]); }
    }
    for (const [a, b] of edges.values()) { const o = mul(norm(sub(lerp(a, b, 0.5), cD)), 0.06); near.metal.beam(add(a, o), add(b, o), 0.06, 0.06, rec0, M2.white, undefined, norm(sub(lerp(a, b, 0.5), cD))); }
    far.masonry.dome(cD, Rd, Rd, rec0, MK.composite, 12, 4);
    // the tunnel and its airlock
    const tl = 4 + hh(1, 1, 1) * 3, t0 = add(C3, mul(fD, Rd - 0.6)), t1 = add(C3, mul(fD, Rd + tl)), rt = 1.6;
    for (const gb of [near.masonry, mid.masonry]) gb.cyl(add(t0, [0, 0.3, 0]), add(t1, [0, 0.3, 0]), rt, gb === near.masonry ? 16 : 8, rec0, MK.panels, { a0: 0, a1: Math.PI });
    for (const gb of [near.masonry, mid.masonry]) { const d0 = []; for (let k = 0; k <= 10; k++) { const a = Math.PI * k / 10; d0.push(add(add(t1, [0, 0.3, 0]), add(mul(norm(cross(fD, UP)), Math.cos(a) * rt), [0, Math.sin(a) * rt, 0]))); } gb.poly(d0, fD, d0.map(p => [dot(p, norm(cross(fD, UP))), p[1]]), rec0, MK.panels); }
    const side = norm(cross(UP, fD));
    near.metal.box(add(t1, [0, 1.25, 0]), mul(fD, 0.08), [0, 1.0, 0], mul(side, 0.65), rec0, M2.dark, uvAuto, null);
    near.metal.box(add(t1, [0, 1.25, 0]), mul(fD, 0.05), [0, 1.12, 0], mul(side, 0.8), rec0, M2.hazard, uvAuto, null);
    lamp(near.glass, add(t1, add(mul(fD, 0.1), [0, 2.5, 0])), 0.1, 3);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.3, p = [c[0] + Math.cos(a) * (Rd + 0.3), y0 + 0.4, c[1] + Math.sin(a) * (Rd + 0.3)]; near.metal.box(p, [0.35, 0, 0], [0, 0.4, 0], [0, 0, 0.35], rec0, M2.dark, uvAuto, null); }
  } else if (v.recipe === 'mast') {
    // comms: a tapering triangular lattice mast, panel antennas, aviation lights; a big dish on a pedestal; a hut
    const Hm = kv(K, 'mastHeight', 28 + hh(1, 1, 3) * 22), r0 = 2.6, r1 = 0.55, side = norm(cross(UP, fD)), mc = add(C3, mul(fD, -P0.hw * 0.35));
    const leg = (k, t) => { const a = k * 2 * Math.PI / 3 + 0.3, r = r0 + (r1 - r0) * t; return [mc[0] + Math.cos(a) * r, y0 + t * Hm, mc[2] + Math.sin(a) * r]; };
    const nLv = Math.round(Hm / 3);
    for (let k = 0; k < 3; k++) {
      for (const gb of [near.metal, mid.metal]) gb.beam(leg(k, 0), leg(k, 1), 0.09, 0.09, rec0, M2.white);
      for (let i = 0; i < nLv; i++) {
        const ta = i / nLv, tb = (i + 1) / nLv;
        near.metal.beam(leg(k, tb), leg((k + 1) % 3, tb), 0.035, 0.035, rec0, M2.white);
        near.metal.beam(leg(k, ta), leg((k + 1) % 3, tb), 0.025, 0.025, rec0, M2.white);
        if (i % 3 === 0) mid.metal.beam(leg(k, ta), leg((k + 1) % 3, tb), 0.04, 0.04, rec0, M2.white);
      }
    }
    far.masonry.cyl(add(mc, [0, 0, 0]), add(mc, [0, Hm, 0]), 1.2, 3, rec0, MK.composite, { r1: 0.3 });
    for (let k = 0; k < 3; k++) { const p = leg(k, 0.94), a = k * 2 * Math.PI / 3 + 0.3 + Math.PI / 3, o = [Math.cos(a), 0, Math.sin(a)]; near.metal.box(add(add(lerp(leg(k, 0.94), leg((k + 1) % 3, 0.94), 0.5), mul(o, 0.25)), [0, 0, 0]), mul(o, 0.12), [0, 1.2, 0], mul([-o[2], 0, o[0]], 0.3), rec0, M2.white, uvAuto, null); void p; }
    near.metal.cyl(add(mc, [0, Hm, 0]), add(mc, [0, Hm + 5, 0]), 0.08, 6, rec0, M2.white, { r1: 0.03 });
    for (const t of [0.5, 1]) lamp(near.glass, add(mc, [0, Hm * t + (t === 1 ? 5.1 : 0), 0]), 0.16, 4), lamp(mid.glass, add(mc, [0, Hm * t + (t === 1 ? 5.1 : 0), 0]), 0.2, 4);
    for (let i = 1; i < nLv; i += 4) for (const gb of [near.metal, mid.metal]) for (let k = 0; k < 3; k++) gb.beam(leg(k, i / nLv), leg((k + 1) % 3, i / nLv), 0.06, 0.06, rec0, M2.hazard);
    // dish
    const dc = add(C3, add(mul(fD, P0.hw * 0.35), mul(side, (hh(2, 2, 2) - 0.5) * P0.hl * 0.6))), Rd = 3.5 + hh(3, 3, 3) * 4, ped = Rd * 0.75;
    for (const gb of [near.masonry, mid.masonry, far.masonry]) gb.cyl(add(dc, [0, -0.2, 0]), add(dc, [0, ped, 0]), Rd * 0.22, gb === far.masonry ? 8 : 16, rec0, MK.concrete, { caps: true, r1: Rd * 0.16 });
    const az = hh(4, 4, 4) * Math.PI * 2, el = 0.35 + hh(5, 5, 5) * 0.6, D = norm([Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]);
    const hub = add(dc, [0, ped + Rd * 0.25, 0]);
    for (const s of [-1, 1]) near.metal.beam(add(dc, [s * Rd * 0.18, ped, 0]), add(hub, [s * Rd * 0.18, 0, 0]), 0.15, 0.15, rec0, M2.white);
    dish(near.metal, add(hub, mul(D, -Rd * 0.1)), D, Rd, rec0, 28); dish(mid.metal, add(hub, mul(D, -Rd * 0.1)), D, Rd, rec0, 12);
    // equipment hut
    const hc = add(C3, add(mul(fD, P0.hw * 0.3), mul(side, P0.hl * 0.55 * (hh(2, 2, 2) < 0.5 ? 1 : -1))));
    for (const gb of [near.masonry, mid.masonry]) gb.box(add(hc, [0, 1.4, 0]), mul(fD, 1.6), [0, 1.4, 0], mul(side, 2.4), rec0, MK.panels, uvAuto, null);
    near.metal.box(add(hc, add(mul(fD, 1.65), [0, 1.05, 0])), mul(fD, 0.05), [0, 1.05, 0], mul(side, 0.5), rec0, M2.dark, uvAuto, null);
    near.metal.box(add(hc, add(mul(side, 2.5), [0, 1.5, 0])), mul(side, 0.12), [0, 0.45, 0], mul(fD, 0.6), rec0, M_.ac, uvAuto, null);
    near.metal.cyl(add(hc, [0, 2.8, 0]), add(add(mc, [0, 4, 0]), mul(side, 0)), 0.08, 6, rec0, M2.dark, {});
  } else if (v.recipe === 'cooling' || v.recipe === 'reactor') {
    if (v.recipe === 'cooling') {
      // hyperboloid shell on raking legs, open at the foot; streaked concrete; a lip at the top; ladders
      const Rb = Math.min(P0.hl, P0.hw) * 0.96, Hc = Rb * kv(K, 'height', 2.0 + hh(1, 1, 4) * 0.5), yw = Hc * 0.78, rw = Rb * 0.6, cc = yw / Math.sqrt(Math.pow(Rb / rw, 2) - 1), gapH = 4.5;
      const r = y => rw * Math.sqrt(1 + Math.pow((y - yw) / cc, 2)), prof = [];
      for (let i = 0; i <= 14; i++) { const yy = gapH + (Hc - gapH) * i / 14; prof.push([r(yy), yy]); }
      for (const [gb, sg] of [[near.masonry, 48], [mid.masonry, 24], [far.masonry, 14]]) {
        lathe(gb, C3, prof, sg, rec0, MK.concrete); if (gb !== far.masonry) lathe(gb, C3, prof.map(([rr, yy]) => [rr - 0.35, yy]), sg, rec0, 6, { inside: true });
      }
      for (const gb of [near.masonry, mid.masonry]) { lathe(gb, C3, [[r(Hc) - 0.35, Hc], [r(Hc) + 0.15, Hc + 0.02], [r(Hc) + 0.15, Hc + 0.6], [r(Hc) - 0.35, Hc + 0.6]], gb === near.masonry ? 48 : 24, rec0, MK.concrete); lathe(gb, C3, [[r(gapH) + 0.05, gapH - 0.7], [r(gapH) + 0.05, gapH + 0.1]], gb === near.masonry ? 48 : 24, rec0, MK.concrete); }
      const nLeg = 36;
      for (let k = 0; k < nLeg; k++) for (const s of [-1, 1]) {
        const a = k * 2 * Math.PI / nLeg, a2 = a + s * Math.PI / nLeg, b = [c[0] + Math.cos(a) * (Rb + 0.4), y0 - 0.2, c[1] + Math.sin(a) * (Rb + 0.4)], t = [c[0] + Math.cos(a2) * r(gapH), y0 + gapH - 0.7, c[1] + Math.sin(a2) * r(gapH)];
        near.masonry.beam(b, t, 0.28, 0.28, rec0, MK.concrete); if (k % 2 === 0 && s > 0) mid.masonry.beam(b, t, 0.3, 0.3, rec0, MK.concrete);
      }
      // a dark pond inside and a water curtain stain at the foot
      for (const gb of [near.masonry, mid.masonry]) lathe(gb, C3, [[Rb * 0.98, 0.4], [0.01, 0.4]], 24, rec0, 6);
      const la = Math.atan2(fD[2], fD[0]);
      for (let y = gapH + 1; y < Hc - 0.5; y += 0.3) { const rr = r(y) + 0.12; near.metal.beam([c[0] + Math.cos(la - 0.008) * rr, y0 + y, c[1] + Math.sin(la - 0.008) * rr], [c[0] + Math.cos(la + 0.008) * rr, y0 + y, c[1] + Math.sin(la + 0.008) * rr], 0.012, 0.012, rec0, M_.rail); }
      for (const s of [-1, 1]) { const pts = []; for (let y = gapH; y <= Hc; y += 2) { const rr = r(y) + 0.14; pts.push([c[0] + Math.cos(la + s * 0.01) * rr, y0 + y, c[1] + Math.sin(la + s * 0.01) * rr]); } for (let i = 0; i < pts.length - 1; i++) near.metal.beam(pts[i], pts[i + 1], 0.02, 0.02, rec0, M_.rail); }
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; lamp(near.glass, [c[0] + Math.cos(a) * (r(Hc) + 0.2), y0 + Hc + 0.7, c[1] + Math.sin(a) * (r(Hc) + 0.2)], 0.12, 4); }
    } else {
      // reactor: a containment drum and dome, gantries with rails, a stair tower, big pipes, a hatch, a vent stack
      const Rr = Math.min(P0.hl, P0.hw) * 0.55, Hr = 18 + hh(1, 1, 5) * 14, cR = add(C3, mul(fD, -Math.min(P0.hl, P0.hw) * 0.25));
      for (const [gb, sg] of [[near.masonry, 40], [mid.masonry, 20], [far.masonry, 12]]) { gb.cyl(add(cR, [0, -0.3, 0]), add(cR, [0, Hr, 0]), Rr, sg, rec0, MK.concrete, {}); gb.dome(add(cR, [0, Hr, 0]), Rr, Rr * 0.75, rec0, MK.concrete, sg, gb === near.masonry ? 8 : 4); }
      for (const yy of [Hr * 0.35, Hr * 0.7]) {
        for (const gb of [near.metal, mid.metal]) lathe(gb, add(cR, [0, yy, 0]), [[Rr, 0], [Rr + 1.4, 0], [Rr + 1.4, 0.15], [Rr, 0.15]], gb === near.metal ? 40 : 20, rec0, M2.dark);
        railRing(near.metal, cR, Rr + 1.3, cR[1] + yy + 0.15, 44, 1.0);
        for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; near.metal.beam([cR[0] + Math.cos(a) * Rr, cR[1] + yy - 1.0, cR[2] + Math.sin(a) * Rr], [cR[0] + Math.cos(a) * (Rr + 1.3), cR[1] + yy, cR[2] + Math.sin(a) * (Rr + 1.3)], 0.05, 0.05, rec0, M2.dark); }
      }
      const side = norm(cross(UP, fD)), stc = add(cR, add(mul(side, Rr + 3.2), [0, 0, 0]));
      for (const gb of [near.masonry, mid.masonry, far.masonry]) gb.box(add(stc, [0, Hr * 0.4, 0]), mul(fD, 2.2), [0, Hr * 0.4 + 0.3, 0], mul(side, 2.2), rec0, MK.panels, uvAuto, null);
      for (let y = 3; y < Hr * 0.8; y += 3.2) for (const gb of [near.glass]) gb.box(add(stc, add(mul(fD, 2.21), [0, y, 0])), mul(fD, 0.01), [0, 0.6, 0], mul(side, 1.4), rec0, glassPack(hh(y, 2, 2), 2.8, 1.2, G_.glass), () => [0.5, 0.5], null);
      for (let k = 0; k < 3; k++) {
        const a = Math.atan2(fD[2], fD[0]) + Math.PI + (k - 1) * 0.5, from = [cR[0] + Math.cos(a) * Rr, cR[1] + 4 + k * 1.6, cR[2] + Math.sin(a) * Rr], elb = [cR[0] + Math.cos(a) * (Rr + 5), from[1], cR[2] + Math.sin(a) * (Rr + 5)];
        for (const gb of [near.metal, mid.metal]) { gb.cyl(from, elb, 0.55, gb === near.metal ? 14 : 6, rec0, M2.white, {}); gb.cyl(elb, [elb[0], y0 - 0.2, elb[2]], 0.55, gb === near.metal ? 14 : 6, rec0, M2.white, {}); }
        near.metal.cyl(add(elb, [0, -0.6, 0]), add(elb, [0, 0.6, 0]), 0.62, 14, rec0, M2.dark, { caps: true });
      }
      near.metal.box(add(add(cR, mul(fD, Rr + 0.15)), [0, 2.3, 0]), mul(fD, 0.2), [0, 2.0, 0], mul(side, 1.6), rec0, M2.hazard, uvAuto, null);
      near.metal.box(add(add(cR, mul(fD, Rr + 0.3)), [0, 2.2, 0]), mul(fD, 0.12), [0, 1.8, 0], mul(side, 1.35), rec0, M2.dark, uvAuto, null);
      const vs = add(C3, add(mul(fD, Math.min(P0.hl, P0.hw) * 0.6), mul(side, -Rr * 0.9))), Hv = Hr * 1.7;
      for (const [gb, sg] of [[near.metal, 16], [mid.metal, 8], [far.masonry, 6]]) gb.cyl(vs, add(vs, [0, Hv, 0]), 1.0, sg, rec0, gb === far.masonry ? MK.concrete : M2.white, { r1: 0.8 });
      for (let i = 1; i < 6; i += 2) for (const gb of [near.metal, mid.metal]) gb.cyl(add(vs, [0, Hv * i / 6, 0]), add(vs, [0, Hv * (i + 1) / 6, 0]), 1.0 - 0.2 * (i / 6) + 0.01, gb === near.metal ? 16 : 8, rec0, M2.hazard, { r1: 1.0 - 0.2 * ((i + 1) / 6) + 0.01 });
      lamp(near.glass, add(vs, [0, Hv + 0.2, 0]), 0.2, 4);
    }
  } else if (v.recipe === 'containers') {
    // modular stack: ISO containers on a grid with walkways between rows, stairs, doors, windows, lights, solar
    const L20 = 6.06, L40 = 12.19, Wc = 2.44, Hc = 2.59, side = W3, along = A3, levels = Math.round(kv(K, 'levels', Math.max(1, Math.min(5, v.storeys || 2))));
    const PAL = [[0.55, 0.16, 0.10], [0.12, 0.28, 0.50], [0.16, 0.38, 0.22], [0.85, 0.42, 0.10], [0.60, 0.62, 0.60], [0.80, 0.68, 0.18], [0.85, 0.85, 0.82], [0.36, 0.16, 0.30]];
    const recs = PAL.map(col => { const f = { ...facades[v.recs[0]], wall: col }; facades.push(f); return R(facades.length - 1); });
    const rows = Math.max(1, Math.floor((P0.hw * 2 + 1.4) / (Wc + 1.4))), w0 = -((rows * Wc + (rows - 1) * 1.4) / 2) + Wc / 2;
    for (let lv = 0; lv < levels; lv++) for (let r2 = 0; r2 < rows; r2++) {
      let a = -P0.hl, k = 0;
      while (a < P0.hl - L20 + 0.01) {
        const big = hh(lv * 31 + r2, k, 1) < 0.4 && a + L40 <= P0.hl, Lc = big ? L40 : L20;
        if (lv > 0 && hh(lv, r2 * 13 + k, 2) < 0.18 + lv * 0.12) { a += Lc + 0.15; k++; continue; }
        const w = w0 + r2 * (Wc + 1.4), cc = add(add(add(C3, mul(along, a + Lc / 2)), mul(side, w)), [0, lv * Hc + Hc / 2, 0]), rc = recs[Math.floor(hh(lv, r2, k * 7 + 3) * PAL.length)];
        for (const gb of [near.masonry, mid.masonry, far.masonry]) gb.box(cc, mul(along, Lc / 2), [0, Hc / 2, 0], mul(side, Wc / 2), rc, MK.ribbed, (p, nn) => Math.abs(nn[1]) > 0.7 ? [dot(p, along), dot(p, side)] : Math.abs(dot(nn, along)) > 0.7 ? [dot(p, side), p[1]] : [dot(p, along), p[1]], null);
        // door end: locking bars; the cut-in window and a light on lived-in ones
        const endS = hh(lv, r2, k * 5) < 0.5 ? 1 : -1, ep = add(cc, mul(along, endS * (Lc / 2 + 0.03)));
        for (const s of [-0.85, -0.35, 0.35, 0.85]) near.metal.cyl(add(ep, add(mul(side, s), [0, -Hc / 2 + 0.15, 0])), add(ep, add(mul(side, s), [0, Hc / 2 - 0.15, 0])), 0.025, 4, rc, M_.rail, {});
        const sF = (r2 - (rows - 1) / 2) >= 0 ? 1 : -1, lived = hh(lv, r2, k * 3 + 1) < 0.65;
        if (lived) {
          const wp = add(cc, add(mul(side, sF * (Wc / 2 + 0.02)), mul(along, (hh(lv, r2, k + 9) - 0.5) * (Lc - 3))));
          const nn = mul(side, sF), X = mul(along, 0.8), Y = [0, 0.55, 0];
          gquad(near.glass, [sub(sub(wp, X), Y), add(sub(wp, Y), X), add(add(wp, X), Y), add(sub(wp, X), Y)].map(p => add(p, [0, 0.2, 0])).map((p, i, arr) => sF > 0 ? p : arr[[1, 0, 3, 2][i]]), nn, rc, glassPack(hh(lv, r2, k), 1.6, 1.1, G_.glass));
          near.metal.box(add(wp, add(mul(nn, 0.04), [0, 0.2, 0])), add(X, mul(along, 0.06)), add(Y, [0, 0.06, 0]), mul(nn, 0.03), rc, M2.dark, uvAuto, null);
          mid.glass.poly([sub(sub(wp, X), Y), add(sub(wp, Y), X), add(add(wp, X), Y), add(sub(wp, X), Y)].map(p => add(add(p, [0, 0.2, 0]), mul(nn, 0.01))), nn, [[0, 0], [1, 0], [1, 1], [0, 1]], rc, glassPack(hh(lv, r2, k), 1.6, 1.1, G_.glass));
          if (hh(lv, r2, k + 50) < 0.5) near.metal.box(add(wp, add(add(mul(nn, 0.3), mul(along, 1.4)), [0, 0.6, 0])), mul(along, 0.4), [0, 0.3, 0], mul(nn, 0.25), rc, M_.ac, uvAuto, null);
          lamp(near.glass, add(wp, add(mul(nn, 0.06), [0, 1.05, 0])), 0.05, hue);
        }
        a += Lc + 0.15 + (hh(lv, r2, k + 70) < 0.15 ? 2 : 0); k++;
      }
    }
    // walkways between rows on the upper levels, and stairs at one end
    for (let lv = 1; lv < levels; lv++) for (let r2 = 0; r2 < rows - 1; r2++) {
      const w = w0 + r2 * (Wc + 1.4) + Wc / 2 + 0.7, yy = y0 + lv * Hc;
      const cw = add(add(C3, mul(side, w)), [0, yy, 0]);
      for (const gb of [near.metal, mid.metal]) gb.box(add(cw, [0, 0.03, 0]), mul(along, P0.hl), [0, 0.03, 0], mul(side, 0.68), rec0, M2.dark, uvAuto, null);
      for (const s of [-1, 1]) near.metal.beam(add(add(cw, mul(along, -P0.hl)), add(mul(side, s * 0.65), [0, 1.0, 0])), add(add(cw, mul(along, P0.hl)), add(mul(side, s * 0.65), [0, 1.0, 0])), 0.02, 0.02, rec0, M_.rail);
    }
    if (levels > 1) for (let lv = 0; lv < levels - 1; lv++) {
      const w = w0 + Wc / 2 + 0.7 + (rows > 1 ? 0 : 1.5), p0 = add(add(C3, add(mul(along, P0.hl + 0.4), mul(side, w))), [0, lv * Hc, 0]);
      stair(near.metal, add(p0, mul(along, (lv % 2 ? -1 : 1) * 0)), norm(add(mul(side, 0.001), mul(along, 1))).map(z => z), Hc, 1.1);
      vbox(near.metal, add(p0, add(mul(along, Hc / 0.19 * 0.27 + 0.6), [0, Hc - 0.05, 0])), mul(along, 0.6), [0, 0.05, 0], mul(side, 0.6), rec0, M2.dark);
    }
    if (K.solar > 0 || hh(9, 9, 9) < 0.5) for (let r2 = 0; r2 < rows; r2++) for (let a = -P0.hl + 1.2; a < P0.hl - 1; a += 2.2) {
      if (hh(r2, Math.round(a), 77) > 0.55) continue;
      const w = w0 + r2 * (Wc + 1.4), cc = add(add(add(C3, mul(along, a)), mul(side, w)), [0, levels * Hc + 0.45, 0]);
      const q = [add(add(cc, mul(along, -0.8)), add(mul(side, -0.6), [0, -0.2, 0])), add(add(cc, mul(along, 0.8)), add(mul(side, -0.6), [0, -0.2, 0])), add(add(cc, mul(along, 0.8)), add(mul(side, 0.6), [0, 0.2, 0])), add(add(cc, mul(along, -0.8)), add(mul(side, 0.6), [0, 0.2, 0]))];
      const nn = norm(cross(sub(q[1], q[0]), sub(q[3], q[0])));
      gquad(near.glass, nn[1] > 0 ? q : q.slice().reverse(), nn[1] > 0 ? nn : mul(nn, -1), rec0, glassPack(0, 1.6, 1.25, G2.solar));
    }
  } else if (v.recipe === 'skybridge') {
    // an enclosed bridge between towers: deck and roof slabs, a glazing band both sides, a truss under, strips at the edges
    const Lb = P0.hl + 0.6, Wb = P0.hw, Hb = kv(K, 'tubeHeight', 3.4), AX = A3, SX = W3, cB = add(C3, [0, 0, 0]);
    for (const [gb, k] of [[near.masonry, MK.panels], [mid.masonry, MK.panels], [far.masonry, MK.panels]]) {
      gb.box(add(cB, [0, 0.25, 0]), mul(AX, Lb), [0, 0.25, 0], mul(SX, Wb), rec0, k, uvAuto, null);
      gb.box(add(cB, [0, Hb - 0.3, 0]), mul(AX, Lb), [0, 0.3, 0], mul(SX, Wb + 0.15), rec0, k, uvAuto, null);
      if (gb === far.masonry) gb.box(add(cB, [0, Hb / 2, 0]), mul(AX, Lb), [0, Hb / 2 - 0.5, 0], mul(SX, Wb - 0.05), rec0, k, uvAuto, ['+y', '-y']);
    }
    for (const s2 of [-1, 1]) {
      const o = add(cB, mul(SX, s2 * Wb)), q = [add(add(o, mul(AX, -Lb)), [0, 0.5, 0]), add(add(o, mul(AX, Lb)), [0, 0.5, 0]), add(add(o, mul(AX, Lb)), [0, Hb - 0.6, 0]), add(add(o, mul(AX, -Lb)), [0, Hb - 0.6, 0])];
      for (const gb of [near.glass, mid.glass]) gb.poly(q, mul(SX, s2), [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(s2, 3, 3), Math.min(3.15, Lb * 2), Hb - 1.1, G_.glass));
      for (let a = -Lb; a <= Lb + 0.01; a += 2.0) near.metal.box(add(add(o, mul(AX, a)), [0, Hb / 2, 0]), mul(AX, 0.05), [0, Hb / 2 - 0.5, 0], mul(SX, 0.06), rec0, M2.dark, uvAuto, null);
      for (const gb of [near.glass, mid.glass]) gb.box(add(add(o, mul(SX, s2 * 0.02)), [0, 0.5, 0]), mul(AX, Lb), [0, 0.04, 0], mul(SX, 0.04), rec0, strip(hue, 2, 0.08), () => [0.5, 0.5], null);
      for (let a = -Lb; a < Lb - 0.01; a += 3) near.metal.beam(add(add(o, mul(AX, a)), [0, -0.05, 0]), add(add(cB, mul(AX, a + 1.5)), [0, -1.2, 0]), 0.06, 0.06, rec0, M2.dark);
    }
    near.metal.beam(add(cB, add(mul(AX, -Lb), [0, -1.2, 0])), add(cB, add(mul(AX, Lb), [0, -1.2, 0])), 0.1, 0.1, rec0, M2.dark);
  } else if (v.recipe === 'organic') {
    // alien: lofted pods with lobed sections, ribs running up them, glowing oval membranes, spines and roots
    const nP = Math.round(kv(K, 'pods', 1 + (P0.hl * P0.hw > 40 ? 1 : 0) + (P0.hl * P0.hw > 110 ? 1 : 0))), Ht = v.H * 1.15;
    const pods = [];
    for (let k = 0; k < nP; k++) {
      const s = nP === 1 ? 0 : (k / (nP - 1) - 0.5) * 2, rx = Math.min(P0.hw, P0.hl / nP * 1.15) * (0.85 + hh(k, 1, 1) * 0.15), h = Ht * (k === 0 ? 1 : 0.55 + hh(k, 2, 2) * 0.35);
      pods.push({ cen: add(add(C3, mul(A3, s * (P0.hl - rx * 0.9))), mul(W3, (hh(k, 3, 3) - 0.5) * Math.max(0, P0.hw - rx))), rx, h, lob: 3 + Math.floor(hh(k, 4, 4) * 4), ph: hh(k, 5, 5) * 6.28, tw: (hh(k, 6, 6) - 0.5) * 1.2 });
    }
    const rAt = (pd, t, a) => pd.rx * Math.pow(Math.sin(Math.PI * clamp(0.06 + 0.9 * t, 0, 1)), 0.55) * (1 - 0.55 * smooth(0.55, 1, t)) * (1 + 0.1 * Math.sin(pd.lob * (a + pd.tw * t) + pd.ph)) * (1 + 0.08 * Math.sin(t * 9 + pd.ph));
    const P3 = (pd, t, a) => { const r = rAt(pd, t, a); return add(pd.cen, [Math.cos(a) * r, -0.6 + t * pd.h, Math.sin(a) * r]); };
    for (const pd of pods) {
      for (const [gb, nS, m] of [[near.masonry, 18, 28], [mid.masonry, 9, 14], [far.masonry, 5, 8]]) {
        const rings = []; for (let i = 0; i <= nS; i++) { const t = i / nS; rings.push(Array.from({ length: m }, (_, j) => P3(pd, t, j * 2 * Math.PI / m))); }
        loft(gb, rings, rec0, 0, { orient: (i, j, p) => sub(p, add(pd.cen, [0, -0.6 + (i / nS) * pd.h, 0])) });
        const tip = add(pd.cen, [0, pd.h + pd.rx * 0.6, 0]), last = rings.at(-1);
        for (let j = 0; j < m; j++) gb.poly([last[j], last[(j + 1) % m], tip], norm(sub(last[j], add(pd.cen, [0, pd.h * 0.8, 0]))), [[0, 0], [1, 0], [0.5, 1]], rec0, 0);
      }
      // ribs: bone-coloured, slightly proud, thinning upwards
      const nR = 5 + Math.floor(hh(pd.lob, 7, 7) * 5);
      for (let k = 0; k < nR; k++) {
        const a0 = k * 2 * Math.PI / nR + pd.ph * 0.3;
        let prev = null;
        for (let i = 0; i <= 12; i++) {
          const t = i / 12 * 0.92, a = a0 + pd.tw * t * 0.3, p = P3(pd, t, a), o = mul(norm([Math.cos(a), 0.2, Math.sin(a)]), 0.12), q = add(p, o);
          if (prev) near.masonry.cyl(prev, q, 0.22 * (1 - t * 0.7), 6, rec0, 2, {});
          if (prev && i % 3 === 0) mid.masonry.cyl(prev, q, 0.25, 4, rec0, 2, {});
          prev = q;
        }
      }
      // membranes between the ribs
      const nM = Math.round(pd.h / 3.2 * 3);
      for (let k = 0; k < nM; k++) {
        const t = 0.12 + hh(pd.lob, k, 8) * 0.62, a = hh(pd.lob, k, 9) * 2 * Math.PI, p = P3(pd, t, a), nn = norm(sub(p, add(pd.cen, [0, -0.6 + t * pd.h, 0])));
        const X = norm(cross(UP, nn)), Y = norm(cross(nn, X)), mw = 0.7 + hh(pd.lob, k, 10) * 1.0, mh = mw * (1.2 + hh(pd.lob, k, 11) * 0.8);
        const pts = Array.from({ length: 12 }, (_, j) => { const an = j * Math.PI / 6; return add(add(p, mul(nn, 0.08)), add(mul(X, Math.cos(an) * mw), mul(Y, Math.sin(an) * mh))); });
        const uvs = Array.from({ length: 12 }, (_, j) => [0.5 + Math.cos(j * Math.PI / 6) * 0.5, 0.5 + Math.sin(j * Math.PI / 6) * 0.5]);
        for (const gb of [near.glass, mid.glass]) gb.poly(pts, nn, uvs, rec0, glassPack(hue / 8, Math.min(3.15, mw * 2), Math.min(3.15, mh * 2), G2.membrane));
        for (let j = 0; j < 12; j++) near.masonry.cyl(add(pts[j], mul(nn, 0.02)), add(pts[(j + 1) % 12], mul(nn, 0.02)), 0.08, 4, rec0, 2, {});
      }
      // spines on top, roots at the foot
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + pd.ph, p = P3(pd, 0.82, a); near.masonry.cyl(p, add(p, add(mul([Math.cos(a), 0, Math.sin(a)], 1.2), [0, 2.5 + hh(k, 12, 12) * 2, 0])), 0.18, 5, rec0, 2, { r1: 0.01 }); }
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + pd.ph * 0.7, p = P3(pd, 0.08, a), dir = [Math.cos(a), 0, Math.sin(a)];
        let prev = p;
        for (let i = 1; i <= 4; i++) { const q = add(add(p, mul(dir, i * 0.9)), [0, -0.25 * i, 0]); near.masonry.cyl(prev, q, 0.32 * (1 - i * 0.2), 6, rec0, 2, {}); prev = q; }
      }
    }
    // tubes joining the pods
    for (let k = 1; k < pods.length; k++) { const a = pods[k - 1], b = pods[k], yy = Math.min(a.h, b.h) * 0.3; for (const gb of [near.masonry, mid.masonry]) gb.cyl(add(a.cen, [0, yy, 0]), add(b.cen, [0, yy, 0]), 1.2, gb === near.masonry ? 12 : 6, rec0, 0, {}); }
  }
  void tp; void colours; void GB;
}
