// curved.js: openings in curved surfaces. A surface is a function S(u, v) -> point with u and v in metres (u across or
// around, v up or along a meridian). shellCut tessellates it on a grid whose lines pass through every opening's padded
// box, so each opening sits whole inside one small cell: that cell is triangulated with the opening as a hole (earcut),
// every other cell is a plain quad, and neighbouring cells share their edge points, so there are no cracks. Reveals run
// inward along the surface normal, glass sits at the back of the reveal, a surround can stand proud. The arch outline
// library (round, segmental, pointed, lancet, horseshoe, ogee, trefoil, multifoil, keyhole, Tudor, oculus, slot,
// organic) serves flat walls too. Recipes: domed church parts are in ancient.js; here are the free-form buildings
// (flowing ribbon-window block, undulating stone block, observatory). Methods only; numbers and hashes.
import { woodPack, W_, M_, G_, glassPack, IN_K } from './building.js';
import { loft, ring, lathe, MK, insetPoly } from './scifi.js';
import { kv, kb } from './recipe-knobs.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const UP = [0, 1, 0];
const uvAuto = (p, n) => Math.abs(n[1]) > 0.7 ? [p[0], p[2] + 4096] : [p[0] * -n[2] + p[2] * n[0], p[1]]; /* tops: v kept positive (the masonry shader reads v as height) */

// ---- arch outlines: counter-clockwise points in a w × h box, origin bottom-left; some shapes overhang the box ----------
const bez = (p0, p1, p2, p3, t) => { const s = 1 - t; return [s * s * s * p0[0] + 3 * s * s * t * p1[0] + 3 * s * t * t * p2[0] + t * t * t * p3[0], s * s * s * p0[1] + 3 * s * s * t * p1[1] + 3 * s * t * t * p2[1] + t * t * t * p3[1]]; };
export function archOutline(w, h, shape = 'round', seg = 12, seed = 0) {
  const r = w / 2, P = [[0, 0], [w, 0]];
  const head = (ys, fn) => { P.push([w, ys]); for (let i = 1; i < seg; i++) P.push(fn(i / seg)); P.push([0, ys]); }; /* fn(t): t 0 right spring → 1 left spring */
  switch (shape) {
    case 'rect': P.push([w, h], [0, h]); break;
    case 'round': { const ys = Math.max(0.01, h - r); head(ys, t => [r + r * Math.cos(t * Math.PI), ys + r * Math.sin(t * Math.PI)]); break; }
    case 'segmental': { const rise = Math.min(r * 0.45, h * 0.3), ys = h - rise, R = (r * r + rise * rise) / (2 * rise), a = Math.asin(r / R); head(ys, t => { const an = Math.PI / 2 - a + t * 2 * a; return [r + R * Math.cos(an), ys - (R - rise) + R * Math.sin(an)]; }); break; }
    case 'pointed': case 'lancet': { /* two-centred: equilateral, or sharper */
      const k = shape === 'lancet' ? 1.5 : 1, R = w * k, rise = Math.sqrt(R * R - (R - r) * (R - r)), ys = Math.max(0.01, h - rise), a = Math.acos((R - r) / R);
      head(ys, t => t < 0.5 ? [w - R + R * Math.cos(t * 2 * a), ys + R * Math.sin(t * 2 * a)] : [R - R * Math.cos((1 - t) * 2 * a), ys + R * Math.sin((1 - t) * 2 * a)]);
      break;
    }
    case 'tudor': { /* four-centred: tight haunches, a flat point */
      const rise = Math.min(r * 0.55, h * 0.35), ys = h - rise;
      head(ys, t => { const s = t < 0.5 ? t * 2 : (1 - t) * 2, q = bez([w, ys], [w, ys + rise * 0.6], [r + r * 0.45, h - rise * 0.05], [r, h], s); return t < 0.5 ? q : [w - q[0], q[1]]; });
      break;
    }
    case 'horseshoe': { /* the circle runs on below its centre */
      const phi = 0.42, R = r / Math.cos(phi), yc = Math.max(R * Math.sin(phi) + 0.01, h - R), ys = yc - R * Math.sin(phi);
      head(ys, t => { const an = -phi + t * (Math.PI + 2 * phi); return [r + R * Math.cos(an), yc + R * Math.sin(an)]; });
      break;
    }
    case 'ogee': { /* convex then concave to a point */
      const rise = Math.min(w * 0.9, h * 0.5), ys = h - rise;
      head(ys, t => { const s = t < 0.5 ? t * 2 : (1 - t) * 2, q = bez([w, ys], [w + r * 0.08, ys + rise * 0.55], [r, ys + rise * 0.5], [r, h], s); return t < 0.5 ? q : [w - q[0], q[1]]; });
      break;
    }
    case 'trefoil': case 'multifoil': case 'cusped': { /* lobes round a round (or pointed) head */
      const n = shape === 'trefoil' ? 3 : shape === 'cusped' ? 7 : 5, ys = Math.max(0.01, h - r), c = 0.16, m = seg * 3;
      P.push([w, ys]);
      for (let i = 1; i < m; i++) { const th = i / m * Math.PI, edge = Math.min(th, Math.PI - th), k = c * smooth(0, 0.6 * Math.PI / n, edge), rr = r * (1 - k + k * Math.abs(Math.sin(n * th))); P.push([r + rr * Math.cos(th), ys + rr * Math.sin(th)]); }
      P.push([0, ys]); break;
    }
    case 'keyhole': { /* a slot under a circle */
      const R = r, sw = w * 0.38, yc = h - R; P.length = 0; P.push([r - sw / 2, 0], [r + sw / 2, 0]);
      const a0 = Math.asin(clamp(sw / 2 / R, 0, 1)); for (let i = 0; i <= seg * 2; i++) { const an = -Math.PI / 2 + a0 + i / (seg * 2) * (2 * Math.PI - 2 * a0); P.push([r + R * Math.cos(an), yc + R * Math.sin(an)]); }
      break;
    }
    case 'tdoor': P.length = 0; P.push([w * 0.25, 0], [w * 0.75, 0], [w * 0.75, h * 0.55], [w, h * 0.55], [w, h], [0, h], [0, h * 0.55], [w * 0.25, h * 0.55]); break;
    case 'oculus': { P.length = 0; for (let i = 0; i < seg * 2; i++) { const an = -Math.PI / 2 + i / (seg * 2) * Math.PI * 2; P.push([r + r * Math.cos(an), h / 2 + h / 2 * Math.sin(an)]); } break; }
    case 'slot': { /* a stadium: a ribbon window with round ends */
      const rr = Math.min(h / 2, w / 2); P.length = 0;
      for (let i = 0; i <= seg; i++) { const an = -Math.PI / 2 + i / seg * Math.PI; P.push([w - rr + rr * Math.cos(an), h / 2 + rr * Math.sin(an)]); }
      for (let i = 0; i <= seg; i++) { const an = Math.PI / 2 + i / seg * Math.PI; P.push([rr + rr * Math.cos(an), h / 2 + rr * Math.sin(an)]); }
      break;
    }
    case 'organic': { /* a soft, seeded blob (Gaudí) */
      P.length = 0; const m = seg * 3, hs = i => { const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
      const a1 = hs(1) * 6.28, a2 = hs(2) * 6.28;
      for (let i = 0; i < m; i++) { const an = i / m * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), k = 1 + 0.07 * Math.sin(2 * an + a1) + 0.05 * Math.sin(3 * an + a2), e = 2.6;
        P.push([r + r * k * Math.sign(c) * Math.pow(Math.abs(c), 2 / e), h / 2 + h / 2 * k * Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * (s < 0 ? 0.95 : 1)]); }
      break;
    }
    default: P.push([w, h], [0, h]);
  }
  return P;
}
const area2 = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
// offset a closed 2D outline outward by d (mitred, clamped)
export function offset2(pts, d) {
  const s = area2(pts) > 0 ? 1 : -1, n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], e0 = [p[0] - a[0], p[1] - a[1]], e1 = [b[0] - p[0], b[1] - p[1]];
    const l0 = Math.hypot(...e0) || 1, l1 = Math.hypot(...e1) || 1, n0 = [s * e0[1] / l0, -s * e0[0] / l0], n1 = [s * e1[1] / l1, -s * e1[0] / l1];
    let m = [n0[0] + n1[0], n0[1] + n1[1]]; const ml = Math.hypot(...m) || 1; m = [m[0] / ml, m[1] / ml];
    const k = Math.min(2.5, 1 / Math.max(0.2, m[0] * n0[0] + m[1] * n0[1]));
    return [p[0] + m[0] * d * k, p[1] + m[1] * d * k];
  });
}

// ---- tracery: polylines inside a w × h opening. 'lights2'/'lights3' (mullions, sub-arches, an oculus in the head),
//      'rose' (hub, spokes, cusped ring), 'grid' (mullions and transoms), 'cross' (one of each) --------------------------
export function traceryLines(w, h, kind, shape = 'pointed') {
  const L = [], arc = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const head = archOutline(w, h, shape, 12), ys = head.find(p => p[0] === w && p[1] > 0)?.[1] ?? h - w / 2;
  if (kind === 'lights2' || kind === 'lights3') {
    const n = kind === 'lights2' ? 2 : 3, lw = w / n;
    for (let i = 1; i < n; i++) L.push([[i * lw, 0], [i * lw, ys]]);
    for (let i = 0; i < n; i++) { const sub = archOutline(lw, lw * (shape === 'round' ? 0.5 : 0.87) + 0.01, shape === 'round' ? 'round' : 'pointed', 8); L.push(sub.filter(p => p[1] > 0.005).map(p => [i * lw + p[0], ys + p[1] - 0.01])); }
    const top = h - ys, r = Math.min(lw * 0.55, top * 0.32), cy = ys + lw * 0.87 + r * 0.9;
    if (cy + r < h - 0.05) { L.push(arc(n === 2 ? w / 2 : w / 2, cy, r, 0, Math.PI * 2, 16)); for (let k = 0; k < 4; k++) L.push(arc(w / 2 + Math.cos(k * Math.PI / 2) * r * 0.5, cy + Math.sin(k * Math.PI / 2) * r * 0.5, r * 0.45, k * Math.PI / 2 + Math.PI * 0.55, k * Math.PI / 2 + Math.PI * 1.45, 6)); }
  } else if (kind === 'rose') {
    const R = Math.min(w, h) / 2, cx = w / 2, cy = h / 2, n = 12;
    L.push(arc(cx, cy, R * 0.22, 0, Math.PI * 2, 16), arc(cx, cy, R * 0.62, 0, Math.PI * 2, 24));
    for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n; L.push([[cx + Math.cos(a) * R * 0.22, cy + Math.sin(a) * R * 0.22], [cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98]]); const am = a + Math.PI / n; L.push(arc(cx + Math.cos(am) * R * 0.8, cy + Math.sin(am) * R * 0.8, R * 0.13, 0, Math.PI * 2, 10)); }
  } else if (kind === 'grid' || kind === 'cross') {
    const nx = kind === 'cross' ? 1 : Math.max(1, Math.round(w / 0.6) - 1), ny = kind === 'cross' ? 1 : Math.max(1, Math.round(Math.min(ys, h) / 0.8) - 1);
    for (let i = 1; i <= nx; i++) L.push([[i * w / (nx + 1), 0], [i * w / (nx + 1), kind === 'cross' ? h * 0.98 : ys]]);
    for (let j = 1; j <= ny; j++) L.push([[0, j * Math.min(ys, h) / (ny + 1)], [w, j * Math.min(ys, h) / (ny + 1)]]);
  }
  return L;
}
// onion and bulbous dome profiles [[r, y], ...] from the springing radius R; bulge > 1 swells past the drum, tip draws
// the point in on a concave curve (Russian onion ~1.25, Mughal ~1.15, Persian ~1.05)
export function onionProfile(R, H, bulge = 1.2, n = 20) {
  const P = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, sw = Math.sin(Math.min(1, t / 0.42) * Math.PI / 2), body = t < 0.42 ? R * (1 + (bulge - 1) * sw) : R * bulge * Math.cos((t - 0.42) / 0.58 * Math.PI / 2 * 0.98);
    const tip = t > 0.7 ? Math.pow((1 - t) / 0.3, 1.6) : 1, r = t > 0.7 ? Math.min(body, R * bulge * 0.62 * tip + 0.04) : body;
    P.push([Math.max(0.03, r), H * (t < 0.42 ? t / 0.42 * 0.36 : 0.36 + (t - 0.42) / 0.58 * 0.64)]);
  }
  return P;
}

// ---- a surface's frame at (u, v): point, unit normal (cross(Sv, Su), flipped towards ref when given) ------------------
const frameAt = (S, u, v, ref, sgn) => {
  const e = 0.02, p = S(u, v), su = sub(S(u + e, v), S(u - e, v)), sv = sub(S(u, v + e), S(u, v - e));
  let n = cross(sv, su); if (len(n) < 1e-9) n = ref ? ref(p) : UP; n = mul(norm(n), sgn);
  if (ref) { const r = ref(p); if (dot(n, r) < 0) n = mul(n, -1); }
  return { p, n };
};
// fill a 2D outline (in u, v) mapped through a position function: earcut, winding fixed against the normals
function fillMapped(gb, T, contour, holes, map, rec, kind, uvOf = q => q) {
  const tris = T.ShapeUtils.triangulateShape(contour.map(q => new T.Vector2(q[0], q[1])), holes.map(h => h.map(q => new T.Vector2(q[0], q[1]))));
  const all = contour.concat(...holes), F = all.map(map);
  for (const t of tris) {
    const [a, b, c] = t.map(i => F[i]), fn = cross(sub(b.p, a.p), sub(c.p, a.p)), nn = add(add(a.n, b.n), c.n), o = dot(fn, nn) >= 0 ? t : [t[0], t[2], t[1]];
    const base = gb.count; for (const i of o) { const q = uvOf(all[i]); gb.vert(F[i].p, F[i].n, q[0], q[1], rec, kind); } gb.idx.push(base, base + 1, base + 2);
  }
}

// ---- shellCut: the surface with its openings. holes: [{ u (centre), v (sill), w, h, shape, seed, depth, glass, frame,
//      frameKind, sill, pane: false }]. lod 0 near (reveals, panes, frames), 1 mid (cut, flush panes), 2 far (uncut) ----
export function shellCut(set, T, S, { u0, u1, v0, v1, du = 1.5, dv = 1.5, holes = [], rec, kind = 0, gbKey = 'masonry', ref = null, sign = 1, lod = 0, revealKind = null, uvOf = null, inner = 0, innerKind = null, innerKey = null } = {}) {
  const gb = set[gbKey], k3 = lod === 2 ? 3 : lod === 1 ? 1.6 : 1, DU = du * k3, DV = dv * k3, F = (u, v) => frameAt(S, u, v, ref, sign);
  const H = (lod === 2 ? [] : holes).map(o => {
    const out = archOutline(o.w, o.h, o.shape || 'round', lod === 0 ? 12 : 6, o.seed || 0).map(q => [o.u - o.w / 2 + q[0], o.v + q[1]]);
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of out) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
    const pad = Math.max(0.12, (o.frame || 0) * 0.5 + 0.12);
    const touch = o.v <= v0 + 1e-4; /* a door standing on the bottom edge: a notch, not a hole */
    return { o, out, oa: a, ob: b, touch, a: Math.max(u0, a - pad), b: Math.min(u1, b + pad), c: touch ? v0 : Math.max(v0, c - pad), d: Math.min(v1, d + pad) };
  });
  // bands: merged v ranges; within a band, padded u ranges that touch are split at the middle of the gap
  H.sort((p, q) => p.c - q.c); const bands = [];
  for (const h of H) { const B = bands.at(-1); if (B && h.c < B.d) { B.d = Math.max(B.d, h.d); B.h.push(h); } else bands.push({ c: h.c, d: h.d, h: [h] }); }
  // a padded box that would cut into its neighbour's outline is dropped (its opening is not made)
  const r5 = x => +x.toFixed(5);
  for (const B of bands) {
    B.h.sort((p, q) => p.a - q.a);
    for (let i = 1; i < B.h.length; i++) { const p = B.h[i - 1], q = B.h[i]; if (p.b > q.a) { const m = (p.b + q.a) / 2; if (p.ob >= m - 0.02 || q.oa <= m + 0.02) { B.h.splice(i, 1); H.splice(H.indexOf(q), 1); i--; continue; } p.b = m; q.a = m; } }
    for (const h of B.h) { h.c = r5(B.c); h.d = r5(B.d); h.a = r5(h.a); h.b = r5(h.b); }
  }
  const fine = (xs, step) => { xs = [...new Set(xs.map(x => +x.toFixed(5)))].sort((a, b) => a - b); const o = [xs[0]]; for (let i = 1; i < xs.length; i++) { const n = Math.max(1, Math.ceil((xs[i] - xs[i - 1]) / step - 1e-6)); for (let k = 1; k <= n; k++) o.push(xs[i - 1] + (xs[i] - xs[i - 1]) * k / n); } return o; };
  const U = fine([u0, u1, ...H.flatMap(h => [h.a, h.b])], DU);
  const Vb = [v0, v1, ...bands.flatMap(B => [B.c, B.d])], V = fine(Vb, DV);
  const uvf = uvOf || (q => q), quad = (ua, ub, va, vb) => {
    const q = [[ua, va], [ub, va], [ub, vb], [ua, vb]], f = q.map(([u, v]) => F(u, v)), fn = cross(sub(f[1].p, f[0].p), sub(f[3].p, f[0].p)), ok = dot(fn, add(f[0].n, f[2].n)) >= 0, base = gb.count;
    q.forEach((qq, i) => { const t = uvf(qq); gb.vert(f[i].p, f[i].n, t[0], t[1], rec, kind); });
    if (ok) gb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else gb.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  const inBand = v => bands.find(B => v >= B.c - 1e-6 && v < B.d - 1e-6);
  for (let j = 0; j < V.length - 1; j++) {
    const va = V[j], vb = V[j + 1], B = inBand((va + vb) / 2);
    for (let i = 0; i < U.length - 1; i++) {
      const ua = U[i], ub = U[i + 1], um = (ua + ub) / 2;
      if (B && B.h.some(h => um > h.a && um < h.b)) continue; /* inside a hole cell: done below */
      quad(ua, ub, va, vb);
    }
  }
  // hole cells: contour = the cell edge through every shared grid point, hole = the opening
  const sR = ref ? (p => ref(p)) : null;
  for (const h of H) {
    const us = U.filter(u => u >= h.a - 1e-7 && u <= h.b + 1e-7), vs = V.filter(v => v >= h.c - 1e-7 && v <= h.d + 1e-7);
    if (h.touch) { /* bottom: left run, up the opening and over it, right run */
      const bl = h.out[0][0], br = h.out[1][0], rev = [h.out[0], ...h.out.slice(1).reverse()];
      const C = [...us.filter(u => u < bl - 1e-5).map(u => [u, h.c]), ...rev, ...us.filter(u => u > br + 1e-5).map(u => [u, h.c]), ...vs.slice(1).map(v => [h.b, v]), ...us.slice(0, -1).reverse().map(u => [u, h.d]), ...vs.slice(1, -1).reverse().map(v => [h.a, v])];
      fillMapped(gb, T, C, [], q => F(q[0], q[1]), rec, kind, uvf);
    } else {
      const C = [...us.map(u => [u, h.c]), ...vs.slice(1).map(v => [h.b, v]), ...us.slice(0, -1).reverse().map(u => [u, h.d]), ...vs.slice(1, -1).reverse().map(v => [h.a, v])];
      fillMapped(gb, T, C, [h.out], q => F(q[0], q[1]), rec, kind, uvf);
    }
    const o = h.o, dep = o.depth ?? 0.35, cu = o.u, cv = o.v + o.h / 2, fc = F(cu, cv);
    const ring0 = h.out.map(q => F(q[0], q[1])), back = ring0.map(f => add(f.p, mul(f.n, -dep)));
    // reveal: quads from the face to the back, facing into the opening
    if (lod === 0 || lod === 1) {
      const rk = revealKind ?? kind, n = ring0.length, ctr = add(fc.p, mul(fc.n, -dep / 2));
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, A = ring0[i].p, Bp = ring0[j].p, Cq = back[j], D = back[i], fn = norm(cross(sub(Bp, A), sub(D, A))), mid = mul(add(A, Cq), 0.5);
        const nn = dot(fn, sub(ctr, mid)) >= 0 ? fn : mul(fn, -1), el = len(sub(Bp, A)), ua = i * 0.37;
        gb.poly([A, Bp, Cq, D], nn, [[ua, 0], [ua + el, 0], [ua + el, dep], [ua, dep]], rec, rk);
      }
    }
    // tracery: stone bars in the opening's own coordinates, just in front of the pane
    if (lod === 0 && o.tracery) {
      const td = dep * 0.72, bw = o.barW ?? Math.max(0.06, Math.min(0.14, o.w * 0.035)), P2 = (x, y) => { const f = F(o.u - o.w / 2 + x, o.v + y); return add(f.p, mul(f.n, -td)); };
      for (const line of traceryLines(o.w, o.h, o.tracery, o.shape || 'pointed')) for (let i = 1; i < line.length; i++) gb.beam(P2(...line[i - 1]), P2(...line[i]), bw, bw * 1.3, rec, o.frameKind ?? kind, uvAuto, fc.n);
    }
    // a screen instead of glass: pierced stone (jali) or timber lattice, in the wood material
    if (o.screen != null && lod < 2) {
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of h.out) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
      fillMapped(set.wood, T, h.out, [], q => { const f = F(q[0], q[1]); return { p: add(f.p, mul(f.n, -dep * 0.5)), n: fc.n }; }, rec, woodPack(o.screen, b - a, d - c), q => [(q[0] - a) / (b - a), (q[1] - c) / (d - c)]);
    }
    // a niche or an open doorway gets a back, so the reveal never opens onto nothing
    if (o.pane === false && o.screen == null && o.back !== false && lod < 2) fillMapped(gb, T, h.out, [], q => { const f = F(q[0], q[1]); return { p: add(f.p, mul(f.n, -dep)), n: fc.n }; }, rec, revealKind ?? kind);
    // the pane at the back of the reveal (flat at the opening's centre normal)
    if (o.pane !== false && o.screen == null) {
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of h.out) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
      const gk = glassPack(o.seed01 ?? ((o.seed || 1) * 0.6180339 % 1), b - a, d - c, o.glass ?? G_.glass), pd = lod === 0 ? dep * 0.92 : lod === 1 ? 0.08 : 0;
      fillMapped(set.glass, T, h.out, [], q => { const f = F(q[0], q[1]); return { p: add(f.p, mul(f.n, -pd)), n: fc.n }; }, rec, gk, q => [(q[0] - a) / (b - a), (q[1] - c) / (d - c)]);
    }
    // a surround standing proud (archivolt, architrave)
    if (lod === 0 && o.frame) {
      const fd = o.frameDepth ?? 0.12, outer = offset2(h.out, o.frame), fk = o.frameKind ?? kind, n = h.out.length;
      const I = h.out.map(q => { const f = F(q[0], q[1]); return add(f.p, mul(f.n, fd)); }), O = outer.map(q => { const f = F(q[0], q[1]); return { p: add(f.p, mul(f.n, fd)), q: f.p, n: f.n }; });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, nf = ring0[i].n;
        gb.poly([I[i], I[j], O[j].p, O[i].p], nf, [[h.out[i][0], h.out[i][1]], [h.out[j][0], h.out[j][1]], [outer[j][0], outer[j][1]], [outer[i][0], outer[i][1]]], rec, fk);
        const e = sub(O[j].p, O[i].p), side = norm(cross(e, nf)), sOut = dot(side, sub(O[i].p, I[i])) >= 0 ? side : mul(side, -1);
        gb.poly([O[i].p, O[j].p, O[j].q, O[i].q], sOut, [[0, 0], [len(e), 0], [len(e), fd], [0, fd]], rec, fk);
        const ein = sub(I[j], I[i]), sIn = mul(sOut, -1);
        gb.poly([I[i], I[j], ring0[j].p, ring0[i].p], sIn, [[0, 0], [len(ein), 0], [len(ein), fd], [0, fd]], rec, fk);
      }
    }
  }
  // an inner face `inner` metres behind this one (walk-in interiors): the same openings, its own panes facing inward
  // (stained glass glows from inside); the reveals above should be `inner` deep so they meet it
  if (inner > 0 && lod === 0) {
    const S2 = (u, v) => { const f = F(u, v); return sub(f.p, mul(f.n, inner)); }, ref2 = p => mul(ref ? ref(p) : F((u0 + u1) / 2, (v0 + v1) / 2).n, -1);
    shellCut(set, T, S2, { u0, u1, v0, v1, du, dv, rec, kind: (innerKind ?? kind) + ((innerKey ?? gbKey) === 'masonry' || (innerKey ?? gbKey) === 'paving' ? IN_K : 0), gbKey: innerKey ?? gbKey, ref: ref2, sign: -sign, lod, uvOf, holes: holes.filter(o => !(o.pane === false && o.back !== false)).map(o => ({ ...o, depth: 0.001, pane: false, back: false, frame: 0, tracery: null, screen: null, innerGlass: null })) });
    for (const o of holes) if (o.innerGlass != null && o.pane !== false) {
      const out = archOutline(o.w, o.h, o.shape || 'round', 12, o.seed || 0).map(q => [o.u - o.w / 2 + q[0], o.v + q[1]]), fc = F(o.u, o.v + o.h / 2), dep = (o.depth ?? 0.35) * 0.92 - 0.02;
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of out) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
      fillMapped(set.glass, T, out, [], q => { const f = F(q[0], q[1]); return { p: add(f.p, mul(f.n, -dep)), n: mul(fc.n, -1) }; }, rec, glassPack(o.seed01 ?? ((o.seed || 1) * 0.6180339 % 1), b - a, d - c, o.innerGlass), q => [(q[0] - a) / (b - a), (q[1] - c) / (d - c)]);
    }
  }
  // far: flush panes on the uncut surface (slightly proud)
  if (lod === 2) for (const o of holes) {
    const out = archOutline(o.w, o.h, o.shape || 'round', 4, o.seed || 0).map(q => [o.u - o.w / 2 + q[0], o.v + q[1]]), fc = F(o.u, o.v + o.h / 2);
    fillMapped(set.glass, T, out, [], q => { const f = F(q[0], q[1]); return { p: add(f.p, mul(f.n, 0.06)), n: fc.n }; }, rec, glassPack(0.3, o.w, o.h, o.glass ?? G_.glass), q => [(q[0] - o.u + o.w / 2) / o.w, (q[1] - o.v) / o.h]);
  }
}

// ---- surface makers ---------------------------------------------------------------------------------------------------
// drum of radius R round c (u = metres round the base circle from angle ph)
export const drumS = (c, R, ph = 0) => (u, v) => { const a = ph + u / R; return [c[0] + Math.cos(a) * R, c[1] + v, c[2] + Math.sin(a) * R]; };
// surface of revolution from a profile [[r, y], ...]: u = metres round the base circle, v = metres along the profile
export function revS(c, prof, ph = 0) {
  const acc = [0]; for (let i = 1; i < prof.length; i++) acc.push(acc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const R0 = prof[0][0], at = v => { v = clamp(v, 0, acc.at(-1)); let i = 1; while (i < acc.length - 1 && acc[i] < v) i++; const t = (v - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1); return [prof[i - 1][0] + (prof[i][0] - prof[i - 1][0]) * t, prof[i - 1][1] + (prof[i][1] - prof[i - 1][1]) * t]; };
  const S = (u, v) => { const [r, y] = at(v), a = ph + u / R0; return [c[0] + Math.cos(a) * r, c[1] + y, c[2] + Math.sin(a) * r]; };
  S.length_ = acc.at(-1); S.R0 = R0; S.at = at; return S;
}
// a dome meridian: springing radius R, height Hd, shape 0 hemisphere … 1 tall (pointed-ish Florentine), n points
export const domeProfile = (R, Hd, n = 16, top = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI / 2; return [Math.max(top, R * Math.cos(t)), Hd * Math.sin(t)]; });
// ribs over a surface of revolution: proud beams along meridians
export function domeRibs(gb, S, R0, n, rec, kind, { w = 0.35, d = 0.25, v0 = 0, v1 = null, steps = 10, ph = 0 } = {}) {
  const L = v1 ?? S.length_;
  for (let k = 0; k < n; k++) {
    const u = (k / n) * Math.PI * 2 * R0 + ph * R0; let prev = null;
    for (let i = 0; i <= steps; i++) {
      const v = v0 + (L - v0) * i / steps, f = frameAt(S, u, v, null, 1), p = add(f.p, mul(f.n, d / 2));
      if (prev) gb.beam(prev, p, w / 2, d / 2, rec, kind, uvAuto, f.n);
      prev = p;
    }
  }
}

// ---- free-form recipes -------------------------------------------------------------------------------------------------
export const CURVED_RECIPES = ['flowform', 'wavefront', 'observatory'];
export function curvedRecipe(v, x) {
  const { out, rec0, hh, K, P0, THREE, pack } = x, near = out[0], mid = out[1], far = out[2], LV = [near, mid, far], y0 = v.y0;
  const A3 = [P0.ax[0], 0, P0.ax[1]], W3 = [P0.aw[0], 0, P0.aw[1]], C = [P0.c[0], y0, P0.c[1]];
  const at = (a, w, y = 0) => add(C, add(add(mul(A3, a), mul(W3, w)), [0, y, 0]));
  const fl = 3.6;

  if (v.recipe === 'flowform') {
    // a flowing white block: floor rings that swell, lean and pinch (superellipses); continuous ribbon windows with round
    // ends, one per floor, broken by a few solid piers; a recessed glass ground floor; a swooping canopy
    const nF = Math.round(kv(K, 'floors', Math.max(4, v.storeys || 6))), sw0 = kv(K, 'swell', 0.15), ln = kv(K, 'drift', 0.08), Ht = nF * fl, ha = P0.hl * 0.92, hw = P0.hw * 0.9, ph1 = hh(1, 1, 1) * 6.28, ph2 = hh(1, 2, 1) * 6.28;
    const per = Math.PI * (ha + hw) * 1.1; /* ~perimeter, the u range */
    const shape = y => { const t = y / Ht; return { ra: ha * (1 - sw0 + sw0 * Math.sin(t * 2.6 + ph1)), rw: hw * (1 - sw0 * 1.07 + sw0 * 1.07 * Math.sin(t * 3.1 + ph2 + 1)), ox: ha * ln * Math.sin(t * 2.2 + ph2), e: 2.6 + 0.8 * Math.sin(t * 1.7 + ph1) }; };
    const S = (u, vv) => { const s = shape(vv), an = u / per * Math.PI * 2, c = Math.cos(an), si = Math.sin(an), e = s.e; return at(s.ox + s.ra * Math.sign(c) * Math.pow(Math.abs(c), 2 / e), s.rw * Math.sign(si) * Math.pow(Math.abs(si), 2 / e), vv); };
    const holes = [], piers = Math.round(kv(K, 'piers', 3 + Math.floor(hh(1, 3, 1) * 3)));
    for (let f = 1; f < nF; f++) {
      const seg = per / piers, wob = hh(f, 4, 1) * seg * 0.3;
      for (let k = 0; k < piers; k++) { const w = seg * (0.62 + 0.12 * hh(f, k, 5)); holes.push({ u: (k + 0.5) * seg + wob * (k % 2 ? 1 : -1) * 0.3, v: f * fl + 0.75, w, h: 1.9, shape: 'slot', depth: 0.45, glass: G_.glass, seed: f * 13 + k }); }
    }
    const ref = p => sub(p, at(0, 0, p[1] - y0));
    for (let l = 0; l < 3; l++) shellCut(LV[l], THREE, S, { u0: 0, u1: per, v0: fl, v1: Ht, du: 1.6, dv: 1.2, holes, rec: rec0, kind: 12, ref, lod: l });
    // an inner core behind the openings: blocks the view and the light through them
    for (const gb of [near, mid]) { const rs = []; for (let y = fl; y <= Ht + 0.01; y += fl) { const s = shape(y); rs.push(ring(at(s.ox, 0, y), A3, W3, s.ra - 1.4, s.rw - 1.4, 40, s.e)); } loft(gb.masonry, rs, rec0, MK.concrete, { orient: (i, j, p) => ref(p) }); }
    // recessed glass ground floor and soffit
    const g = 1.2, s0 = shape(0), s1 = shape(fl);
    for (const gb of LV) {
      const rA = ring(at(s0.ox, 0, 0), A3, W3, s0.ra - g, s0.rw - g, 48, s0.e), rB = ring(at(s0.ox, 0, fl), A3, W3, s1.ra - g, s1.rw - g, 48, s1.e);
      for (let j = 0; j < 48; j++) { const k = (j + 1) % 48, nn = norm(ref(rA[j])), wq = len(sub(rA[k], rA[j])); gb.glass.poly([rA[j], rA[k], rB[k], rB[j]], nn, [[0, 0], [1, 0], [1, 1], [0, 1]], rec0, glassPack(hh(j, 3, 3), wq, fl - 0.2, G_.glass)); }
      if (gb !== far) for (let j = 0; j < 48; j += 2) gb.metal.cyl(rA[j], rB[j], 0.06, 6, rec0, M_.dark, {});
      const rO = ring(at(s1.ox, 0, fl), A3, W3, s1.ra, s1.rw, 48, s1.e);
      loft(gb.masonry, [rB, rO], rec0, MK.composite, { orient: () => [0, -1, 0] });
    }
    // roof: a slab inside the last ring, with a rooftop plant screen
    const sT = shape(Ht), top = ring(at(sT.ox, 0, Ht), A3, W3, sT.ra, sT.rw, 48, sT.e);
    for (const gb of LV) gb.masonry.poly(top, UP, top.map(p => [p[0], p[2] + 4096]), rec0, MK.composite);
    for (const gb of [near, mid]) { const r0 = ring(at(sT.ox, 0, Ht), A3, W3, sT.ra * 0.45, sT.rw * 0.45, 24, 3), r1 = r0.map(p => add(p, [0, 2.2, 0])); loft(gb.metal, [r0, r1], rec0, M_.white); gb.metal.poly(r1, UP, r1.map(p => [p[0], p[2]]), rec0, M_.white); }
    // a swooping canopy off the front: a lofted ribbon from the wall out over the entrance
    const cw = hw * 0.9, cs = [], canopy = kb(K, 'canopy', true);
    for (let i = 0; i <= 10; i++) { const t = i / 10, a = -ha * (0.5 + 0.9 * t), y = fl * (1 - 0.35 * Math.sin(t * Math.PI * 0.9)) - t * t * 1.2; cs.push([at(a, -cw * (1 - 0.3 * t), y), at(a, cw * (1 - 0.3 * t), y)]); }
    if (canopy) for (const gb of [near, mid]) { loft(gb.masonry, [cs.map(p => p[0]), cs.map(p => p[1])].map(r => r), rec0, MK.composite, { open: true, orient: () => UP, swap: true }); loft(gb.masonry, [cs.map(p => add(p[0], [0, -0.25, 0])), cs.map(p => add(p[1], [0, -0.25, 0]))], rec0, MK.composite, { open: true, orient: () => [0, -1, 0], swap: true }); }
    return;
  }

  if (v.recipe === 'wavefront') {
    // an undulating stone block (Casa Milà-like): the outline is filleted, the wall swells in waves that run along each
    // floor, openings are soft blobs, wrought-iron balconies tangle in front of them, the parapet rolls, chimneys twist
    const nF = Math.round(kv(K, 'floors', Math.max(4, v.storeys || 6))), wv = kv(K, 'wave', 0.75) / 0.75, Ht = nF * fl + 1.2, poly = v.poly.map(p => [p[0], p[1]]);
    // perimeter path: filleted outline, resampled every ~0.5 m
    const fil = []; const n0 = poly.length, R = Math.min(P0.hw * 0.35, 5);
    for (let i = 0; i < n0; i++) {
      const a = poly[(i - 1 + n0) % n0], b = poly[i], c = poly[(i + 1) % n0], d0 = norm([a[0] - b[0], 0, a[1] - b[1]]), d1 = norm([c[0] - b[0], 0, c[1] - b[1]]);
      const p0 = [b[0] + d0[0] * R, b[1] + d0[2] * R], p1 = [b[0] + d1[0] * R, b[1] + d1[2] * R];
      for (let k = 0; k <= 6; k++) { const t = k / 6, s = 1 - t; fil.push([s * s * p0[0] + 2 * s * t * b[0] + t * t * p1[0], s * s * p0[1] + 2 * s * t * b[1] + t * t * p1[1]]); }
    }
    const L = [0]; for (let i = 1; i <= fil.length; i++) { const p = fil[i - 1], q = fil[i % fil.length]; L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
    const per = L.at(-1), area = area2(fil) > 0 ? 1 : -1;
    const path = u => { u = ((u % per) + per) % per; let i = 1; while (L[i] < u) i++; const t = (u - L[i - 1]) / (L[i] - L[i - 1]), p = fil[i - 1], q = fil[i % fil.length]; const d = norm([q[0] - p[0], 0, q[1] - p[1]]); return { p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], o: [d[2] * area, -d[0] * area] }; };
    // waves that run along the wall and drift as they rise, and a rolled lip at every floor line (the slab edges)
    const ph = hh(2, 1, 1) * 6.28, wave = (u, vv) => { const fv = vv / fl - Math.floor(vv / fl), lip = Math.exp(-Math.pow(Math.min(fv, 1 - fv) * fl / 0.45, 2)); return (0.75 * Math.sin(u * 0.27 + ph + 0.9 * Math.sin(vv * 0.33)) + 0.3 * Math.sin(u * 0.09 - vv * 0.2) + 0.35 * lip) * wv; };
    const S = (u, vv) => { const q = path(u), w = wave(u, vv) * smooth(0, 1.5, vv); return [q.p[0] + q.o[0] * w, y0 + vv, q.p[1] + q.o[1] * w]; };
    const holes = [], bay = 3.4, nb = Math.floor(per / bay);
    for (let f = 0; f < nF; f++) for (let k = 0; k < nb; k++) {
      if (hh(f, k, 6) < 0.08) continue;
      const big = f === 0, w = big ? 2.6 : 1.5 + hh(f, k, 7) * 0.5, h = big ? 3.0 : 2.2 + hh(f, k, 8) * 0.3;
      holes.push({ u: (k + 0.5) * per / nb + (hh(f, k, 9) - 0.5) * 0.4, v: f * fl + (big ? 0.2 : 0.6), w, h, shape: 'organic', seed: f * 31 + k, depth: 0.6, glass: G_.glass });
    }
    const ref = p => { const q = [p[0] - P0.c[0], 0, p[2] - P0.c[1]]; return q; };
    for (let l = 0; l < 3; l++) shellCut(LV[l], THREE, S, { u0: 0, u1: per, v0: 0, v1: Ht, du: 0.9, dv: 0.9, holes, rec: rec0, kind: 12, ref, lod: l });
    for (const gb of [near, mid]) { const ip = insetPoly(poly, 1.6), r0 = ip.map(p => [p[0], y0, p[1]]), r1 = ip.map(p => [p[0], y0 + Ht, p[1]]); loft(gb.masonry, [r0, r1], rec0, MK.concrete); }
    // rolling parapet top and roof
    const topR = [], N = Math.ceil(per / 0.6); for (let i = 0; i < N; i++) { const u = i * per / N; topR.push(S(u, Ht)); }
    for (const gb of LV) {
      const inner = topR.map((p, i) => { const q = path(i * per / N); return [p[0] - q.o[0] * 0.5, p[1] + 0.45 * Math.sin(i * per / N * 0.25 + ph) + 0.35, p[2] - q.o[1] * 0.5]; });
      loft(gb.masonry, [topR, inner], rec0, 12, { orient: () => UP });
      gb.roof.poly(inner.map(p => [p[0], y0 + Ht - 0.1, p[2]]), UP, inner.map(p => [p[0], p[2]]), rec0, 0);
    }
    // wrought-iron balconies: tangles of bent bars on the upper floors
    for (const o of holes) if (o.v > fl * 0.5 && hh(o.seed, 1, 2) < kv(K, 'ironBalconies', 0.7)) {
      const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, u = o.u - o.w * 0.75 + t * o.w * 1.5, f0 = path(u); const base = S(u, o.v); pts.push(add(base, [f0.o[0] * 0.75, 0, f0.o[1] * 0.75])); }
      for (let r = 0; r < 5; r++) { let prev = null; for (let i = 0; i < pts.length; i++) { const p = add(pts[i], [0, 0.15 + r * 0.22 + 0.18 * Math.sin(i * 1.3 + r * 2 + o.seed), 0]); if (prev) near.metal.cyl(prev, p, 0.025, 4, rec0, M_.rail, {}); prev = p; } }
      for (let i = 0; i < pts.length; i += 4) near.metal.cyl(pts[i], add(pts[i], [0, 1.1, 0]), 0.03, 4, rec0, M_.rail, {});
      const lip = pts.map(p => add(p, [0, -0.02, 0])), inner2 = lip.map((p, i) => { const f0 = path(o.u - o.w * 0.75 + i / 16 * o.w * 1.5); return [p[0] - f0.o[0] * 0.75, p[1], p[2] - f0.o[1] * 0.75]; });
      for (const gb of [near, mid]) loft(gb.masonry, [inner2, lip], rec0, 12, { open: true, orient: () => UP });
    }
    // twisted chimneys and stair towers on the roof (warriors)
    for (let k = 0; k < Math.round(kv(K, 'roofChimneys', 6)); k++) {
      const q = at((hh(k, 11, 1) - 0.5) * P0.hl * 1.2, (hh(k, 12, 1) - 0.5) * P0.hw * 1.0, Ht + 0.35), hc = 2.2 + hh(k, 13, 1) * 1.8, tw = 0.9 + hh(k, 14, 1) * 0.8;
      for (const gb of [near, mid]) { const rings = []; for (let i = 0; i <= 6; i++) { const t = i / 6, r = 0.55 * (1 - 0.35 * t) * (i === 6 ? 0.8 : 1); rings.push(ring(add(q, [0, t * hc, 0]), [Math.cos(t * tw), 0, Math.sin(t * tw)], [-Math.sin(t * tw), 0, Math.cos(t * tw)], r, r * 0.7, gb === near ? 10 : 6, 3)); } loft(gb.masonry, rings, rec0, 12); gb.masonry.dome(add(q, [0, hc, 0]), 0.42, 0.55, rec0, 12, 8, 3); }
    }
    return;
  }

  if (v.recipe === 'observatory') {
    // a white drum and dome with a meridian slit; shutters drawn aside; the telescope tube points out of the slit
    const R = Math.min(P0.hl, P0.hw) * 0.92, Hd = Math.max(5, R * 0.85), c = at(0, 0, 0), az = K.turn != null ? kv(K, 'turn', 0) * Math.PI / 180 : hh(3, 1, 1) * 6.28;
    const drum = drumS(c, R, az), dh = [{ u: Math.PI * R, v: 0, w: 2.2, h: 2.8, shape: 'rect', depth: 0.4, pane: false }];
    for (let k = 0; k < 6; k++) dh.push({ u: (k + 0.25) / 6 * Math.PI * 2 * R, v: Hd * 0.42, w: 0.9, h: 1.2, shape: 'oculus', depth: 0.3, glass: G_.glass, seed: k });
    for (let l = 0; l < 3; l++) shellCut(LV[l], THREE, drum, { u0: 0, u1: Math.PI * 2 * R, v0: 0, v1: Hd, du: 1.2, dv: 1.2, holes: dh, rec: rec0, kind: MK.composite, ref: p => sub(p, [c[0], p[1], c[2]]), lod: l });
    for (const gb of [near, mid]) lathe(gb.masonry, c, [[R - 0.7, 0], [R - 0.7, Hd]], gb === near ? 48 : 20, rec0, MK.concrete);
    for (const gb of LV) lathe(gb.masonry, add(c, [0, Hd, 0]), [[R + 0.25, -0.05], [R + 0.25, 0.3], [R, 0.3]], gb === near ? 64 : 24, rec0, MK.composite);
    const Rd = R + 0.1, prof = domeProfile(Rd, Rd, 18), dome = revS(add(c, [0, Hd + 0.3, 0]), prof, az), Ld = dome.length_, sw = kv(K, 'slit', 1.6);
    const slit = [{ u: 0.0001 + sw * 0.5 + 0.01, v: 0.3, w: sw, h: Ld * 0.93, shape: 'rect', depth: 0.15, pane: false }];
    for (let l = 0; l < 3; l++) shellCut(LV[l], THREE, dome, { u0: 0, u1: Math.PI * 2 * Rd, v0: 0, v1: Ld, du: 1.2, dv: 1.0, holes: slit, rec: rec0, kind: M_.white, gbKey: 'metal', lod: l, ref: p => sub(p, add(c, [0, Hd + 0.3, 0])) });
    // slit shutters: two curved leaves drawn aside, following the dome
    for (const s of [-1, 1]) for (const gb of [near, mid]) {
      const rows = []; for (let i = 0; i <= 12; i++) { const vv = 0.3 + Ld * 0.93 * i / 12, r2 = []; for (const du2 of [0, 1]) { const u = sw * 0.5 + s * (sw * 0.5 + 0.2 + du2 * sw * 0.55); const f = frameAt(dome, u, vv, p => sub(p, add(c, [0, Hd + 0.3, 0])), 1); r2.push(add(f.p, mul(f.n, 0.12))); } rows.push(r2); }
      loft(gb.metal, [rows.map(r => r[0]), rows.map(r => r[1])], rec0, M_.white, { open: true, swap: true, orient: (i, j, p) => sub(p, add(c, [0, Hd + 0.3, 0])) });
    }
    // the telescope: a tube on a fork mount aimed through the slit
    const fs = frameAt(dome, sw * 0.5, Ld * 0.45, null, 1), aim = norm(sub(fs.p, add(c, [0, Hd + 0.3, 0]))), base = add(c, [0, Hd - 0.2, 0]);
    near.metal.cyl(base, add(base, [0, 1.6, 0]), 0.5, 12, rec0, M_.dark, { caps: true });
    near.metal.cyl(add(add(base, [0, 1.8, 0]), mul(aim, -1.2)), add(add(base, [0, 1.8, 0]), mul(aim, Rd * 0.75)), 0.55, 16, rec0, M_.white, { caps: true });
    near.metal.cyl(add(add(base, [0, 1.8, 0]), mul(aim, Rd * 0.75)), add(add(base, [0, 1.8, 0]), mul(aim, Rd * 0.8)), 0.62, 16, rec0, M_.dark, { caps: true });
    // an annexe with a flat roof and a door
    const ann = [[R * 0.55, R + 2.5], [-R * 0.55, R + 2.5]];
    for (const gb of LV) gb.masonry.box(add(at(0, -(R + 2.5) / 2 - 1.2, 1.7), [0, 0, 0]), mul(A3, R * 0.55), [0, 1.7, 0], mul(W3, 2.4), rec0, MK.composite, uvAuto, null);
    void ann;
  }
}
