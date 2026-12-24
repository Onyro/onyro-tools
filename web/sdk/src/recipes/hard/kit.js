// The hard-surface kit: part operations that make cars, trucks, bikes, aircraft, railings and street furniture from a few curves. Pure JavaScript, no three.js, no DOM: runs in a Worker, in Node (tests) and in the page. every vertex carries a part LABEL (body, glass, tyre, light...), an ANIMATION kind with a pivot (wheel, steering wheel, rotor...) and a shade; sockets name the attach points. const b = new Part(); b.set({ part: P.body }); b.loft({ x0, x1, n, ring, half: ramp, top: ramp, bot: ramp, nTop, nBot }) sections along X from side / plan / section ramps (Houdini-style) b.revolve({ prof: [[axial, radius],...], seg, axis: 'z' }) wheels, tyres, hubs, lamps, tanks, nacelles b.tube({ pts, r, sides }) a swept circle along a polyline (frames, railings, cables, booms) b.extrude({ poly, depth, bevel }) b.box(...) b.blob(...) bevelled prisms, rounded boxes, ellipsoids b.push(T.move(..))... b.pop() b.mirror(fn) b.array(n, step, fn) transforms, mirroring (flips the winding), arrays b.socket('wheelFL', [x, y, z]) attach points, in the final (transformed) space const mesh = b.finish() -> { pos, nrm, info, pa, uv, idx, groups: { opaque: [start, count], glass: [start, count] }, bounds, tris, sockets } Quads are classified by a callback (part: (cell) => label), so one loft can be paint, glass and trim without being cut in pieces: the vertices at a boundary are duplicated, nothing else is.

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
export const sgnpow = (x, p) => Math.sign(x) * Math.pow(Math.abs(x), p);

/* Part labels: The shader reads a table indexed by these numbers (materials.js). */
export const P = { body: 0, glass: 1, tyre: 2, rim: 3, trim: 4, head: 5, tail: 6, indicator: 7, accent: 8, chrome: 9, interior: 10, rotor: 11, plate: 12, decal: 13, cabin: 14, shadow: 15, metal: 16, frame: 17, seat: 18, rubber: 19, beacon: 20 };
export const LABELS = Object.fromEntries(Object.entries(P).map(([k, v]) => [v, k]));
export const TRANSPARENT = new Set([P.glass, P.rotor, P.shadow]);          // drawn in the second (blended) pass
/** Animation kinds (per vertex, with the pivot): what the vertex program does with the instance's wheel angle, steer, rotor phase. */
export const ANIM = { none: 0, wheel: 1, steerWheel: 2, rotorY: 3, rotorX: 4, rotorZ: 5, fork: 6, crank: 7, steer: 8, track: 9 };

/** A Houdini-style ramp: control points [[t, value], ...]; monotone cubic (no overshoot between points), flat beyond the ends. */
export function ramp(pts) {
  const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  if (n === 1) return () => ys[0];
  const d = [], m = new Array(n).fill(0); for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / ((xs[i + 1] - xs[i]) || 1e-9);
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; } else { const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } } }
  return (t) => {
    if (t <= xs[0]) return ys[0]; if (t >= xs[n - 1]) return ys[n - 1]; let i = 0; while (t > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], u = (t - xs[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

// ---------------------------------------------------------------- 3x4 affine transforms (row major: 3 rows of [a b c t])
export const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const mulM = (A, B) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0); return o; };
export const T = {
  move: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z],
  scale: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0],
  rotX: (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; },
  rotY: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; },
  rotZ: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; },
  chain: (...ms) => ms.reduce((a, b) => mulM(a, b), IDENT),
};
const apP = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7], M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11]];
const det3 = (M) => M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]);
const apN = (M, n) => {      // cofactor matrix: the inverse transpose up to a scale, correct for non-uniform scales; the sign of the determinant is removed so a mirror keeps normals outward
  const c0 = [M[5] * M[10] - M[6] * M[9], M[6] * M[8] - M[4] * M[10], M[4] * M[9] - M[5] * M[8]], c1 = [M[2] * M[9] - M[1] * M[10], M[0] * M[10] - M[2] * M[8], M[1] * M[8] - M[0] * M[9]], c2 = [M[1] * M[6] - M[2] * M[5], M[2] * M[4] - M[0] * M[6], M[0] * M[5] - M[1] * M[4]];
  const s = Math.sign(det3(M)) || 1, x = (c0[0] * n[0] + c0[1] * n[1] + c0[2] * n[2]) * s, y = (c1[0] * n[0] + c1[1] * n[1] + c1[2] * n[2]) * s, z = (c2[0] * n[0] + c2[1] * n[1] + c2[2] * n[2]) * s, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class Part {
  constructor() {
    this.pos = []; this.nrm = []; this.lab = []; this.shd = []; this.pv = []; this.uvs = []; this.idx = []; this.sockets = {}; this.M = IDENT; this.stack = [];
    this.st = { part: P.body, anim: 0, pivot: [0, 0, 0], shade: 0.5, crease: 0.5 };
  }
  /** Set the current label / animation / pivot / shade for what comes next. `pivot` is in the local (pre-transform) space of the part; animation pivots are transformed with the geometry. */
  set(o) { Object.assign(this.st, o); return this; }
  /** Run fn with some state set, then put it back. */
  with(o, fn) { const old = { ...this.st }; Object.assign(this.st, o); fn(this); this.st = old; return this; }
  push(M) { this.stack.push(this.M); this.M = mulM(this.M, M); return this; }
  pop() { this.M = this.stack.pop(); return this; }
  /** Run fn inside a transform. */
  at(M, fn) { this.push(M); fn(this); this.pop(); return this; }
  /** fn drawn twice: as it is, and mirrored across the XY plane (z -> -z): the winding is flipped, normals stay outward. Fn gets (b, side) with side = +1, -1. */
  mirror(fn, axis = 'z') { fn(this, 1); this.push(axis === 'z' ? T.scale(1, 1, -1) : axis === 'x' ? T.scale(-1, 1, 1) : T.scale(1, -1, 1)); fn(this, -1); this.pop(); return this; }
  /** n copies, each moved by `step` (a transform or [dx, dy, dz]) more than the last: fn(b, i). */
  array(n, step, fn) { const S = Array.isArray(step) && step.length === 3 ? T.move(...step) : step; for (let i = 0; i < n; i++) { fn(this, i); this.push(S); } for (let i = 0; i < n; i++) this.pop(); return this; }
  socket(name, p, dir) { this.sockets[name] = { p: apP(this.M, p), dir: dir ? apN(this.M, dir) : null }; return this; }
  /** the point after the current transform */
  world(p) { return apP(this.M, p); }

  // ---------------------------------------------------------------- the workhorse: a grid of points becomes smooth, creased, classified quads
  /** rows x cols vertices, P(i, j) -> [x, y, z] (in the current local space). o: closed (columns wrap), part: label or (cell) => label (cell = { i, j, c: centre, n: unit normal, u, v }),
   *  shade, anim, pivot, flip, crease (cos of the angle that stays smooth, default 0.5), uv: [u0, v0, u1, v1], skip: (cell) => bool, out: [x, y, z] a point the surface should face away from (default the centroid) */
  grid(rows, cols, Pf, o = {}) {
    const closed = !!o.closed, nq = closed ? cols : cols - 1, st = this.st, creaseCos = Math.cos(o.crease ?? st.crease ?? 0.5), pts = new Array(rows * cols);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) pts[i * cols + j] = Pf(i, j);
    const at = (i, j) => pts[i * cols + ((j % cols) + cols) % cols];
    const cn = new Array((rows - 1) * nq), cc = new Array((rows - 1) * nq); let cx = 0, cy = 0, cz = 0;
    for (const p of pts) { cx += p[0]; cy += p[1]; cz += p[2]; } const L = pts.length; cx /= L; cy /= L; cz /= L; const out = o.out ?? [cx, cy, cz];
    let sg = 0;
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < nq; j++) {
      const p00 = at(i, j), p10 = at(i + 1, j), p11 = at(i + 1, j + 1), p01 = at(i, j + 1), n = cross(sub(p11, p00), sub(p01, p10)), c = [(p00[0] + p10[0] + p11[0] + p01[0]) / 4, (p00[1] + p10[1] + p11[1] + p01[1]) / 4, (p00[2] + p10[2] + p11[2] + p01[2]) / 4];
      cn[i * nq + j] = n; cc[i * nq + j] = c; sg += dot(n, sub(c, out));
    }
    const flip = (o.flip ? -1 : 1) * (sg < 0 && o.out !== null ? -1 : 1), M = this.M, wflip = det3(M) < 0 ? -1 : 1, base = this.pos.length / 3, un = cn.map((n) => unit(n));
    const cellN = (i, j) => { if (i < 0 || i >= rows - 1) return null; if (closed) j = ((j % nq) + nq) % nq; else if (j < 0 || j >= nq) return null; return [cn[i * nq + j], un[i * nq + j]]; };
    const corner = (i, j, mine) => {      // smooth normal at vertex (i, j) seen from a cell with unit normal `mine`: the cells around it that are not across a crease
      let x = 0, y = 0, z = 0; for (const [di, dj] of [[-1, -1], [-1, 0], [0, -1], [0, 0]]) { const c = cellN(i + di, j + dj); if (!c || dot(c[1], mine) < creaseCos) continue; x += c[0][0]; y += c[0][1]; z += c[0][2]; }
      const l = Math.hypot(x, y, z); return l < 1e-12 ? mine : [x / l, y / l, z / l];
    };
    const ui = o.uv; let ncell = 0;
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < nq; j++) {
      const k = i * nq + j, n = un[k]; if (Math.hypot(...cn[k]) < 1e-10) continue;
      const cell = { i, j, c: cc[k], n, u: j / nq, v: i / (rows - 1) };
      if (o.skip?.(cell)) continue;
      const part = typeof o.part === 'function' ? o.part(cell) : o.part ?? st.part, shade = typeof o.shade === 'function' ? o.shade(cell) : o.shade ?? st.shade, anim = o.anim ?? st.anim, pivot = o.pivot ?? st.pivot;
      if (part < 0) continue;
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], vi = [];
      for (const [a, b] of corners) {
        const p = at(a, b), nn = corner(a, b, n); const wp = apP(M, p), wn = apN(M, [nn[0] * flip, nn[1] * flip, nn[2] * flip]), pv = apP(M, pivot);
        this.pos.push(wp[0], wp[1], wp[2]); this.nrm.push(wn[0], wn[1], wn[2]); this.lab.push(part); this.shd.push(o.shadeAt ? o.shadeAt(p, shade) : shade); this.pv.push(pv[0], pv[1], pv[2], anim);
        if (ui) this.uvs.push(lerp(ui[0], ui[2], b / nq), lerp(ui[1], ui[3], a / (rows - 1))); else this.uvs.push(0, 0);
        vi.push(base + ncell * 4 + vi.length);
      }
      const s = flip * wflip; if (s > 0) this.idx.push(vi[0], vi[1], vi[2], vi[0], vi[2], vi[3]); else this.idx.push(vi[0], vi[2], vi[1], vi[0], vi[3], vi[2]);
      ncell++;
    }
    return this;
  }

  // ---------------------------------------------------------------- operations
  /** Sections along X. half(x), top(x), bot(x) are the plan and side ramps; nTop / nBot the squareness of the section (2 = ellipse, 4+ = a rounded box); ring = points around; warp(x, y, z, i, j) -> [x, y, z] may dent it.
   *  o.x(i) overrides the station positions (cluster stations where the shape changes). open: true leaves the bottom open (a half shell from the left edge over the top to the right: from phi = 0 to PI). */
  loft(o) {
    const n = o.n ?? 32, ring = o.ring ?? 24, half = typeof o.half === 'function' ? o.half : () => o.half, top = o.top, bot = o.bot ?? (() => 0), nT = o.nTop ?? 3, nB = o.nBot ?? nT, shiftZ = o.shiftZ ?? (() => 0);
    const xs = []; for (let i = 0; i <= n; i++) xs.push(o.x ? o.x(i, n) : lerp(o.x0, o.x1, i / n));
    const cols = o.open ? Math.max(3, Math.round(ring / 2)) + 1 : ring, ph = (j) => (o.open ? Math.PI * j / (cols - 1) : TAU * j / ring);
    const sec = o.section;      // optional explicit section: (x, j) -> [z, y] (fractions of half width / of the height range)
    return this.grid(n + 1, cols, (i, j) => {
      const x = xs[i], hw = half(x), t = top(x), b = bot(x), yc = (t + b) / 2, hh = (t - b) / 2, a = ph(j), c = Math.cos(a), s = Math.sin(a);
      let z, y; if (sec) { const q = sec(x, j, cols); z = q[0] * hw; y = b + q[1] * (t - b); } else { const e = s >= 0 ? nT : nB; z = hw * sgnpow(c, 2 / e); y = yc + hh * sgnpow(s, 2 / e); }
      z += shiftZ(x);
      return o.warp ? o.warp(x, y, z, i, j) : [x, y, z];
    }, { closed: !o.open, part: o.part, shade: o.shade, flip: o.flip, out: o.out, crease: o.crease, skip: o.skip, uv: o.uv, shadeAt: o.shadeAt });
  }
  /** Surface of revolution. prof: [[axial, radius], ...] along the axis; the profile's first/last radius 0 closes the ends. axis: 'z' (default: a wheel's axle), 'x' or 'y'. arc: sweep angle (TAU = full). */
  revolve(o) {
    const prof = o.prof, seg = o.seg ?? 16, ax = o.axis ?? 'z', arc = o.arc ?? TAU, a0 = o.a0 ?? 0, full = Math.abs(arc - TAU) < 1e-6, cols = full ? seg : seg + 1;
    return this.grid(prof.length, cols, (i, j) => {
      const [a, r] = prof[i], th = a0 + arc * j / (full ? seg : seg), c = Math.cos(th) * r, s = Math.sin(th) * r;
      return ax === 'z' ? [c, s, a] : ax === 'x' ? [a, c, s] : [s, a, c];
    }, { closed: full, part: o.part, shade: o.shade, flip: o.flip, out: o.out, crease: o.crease, skip: o.skip, anim: o.anim, pivot: o.pivot, uv: o.uv });
  }
  /** A swept circle (or n-gon) along a polyline of [x, y, z] with a radius (number or t => r). pts is resampled with Catmull-Rom (sub = points per input segment). caps: close the ends. */
  tube(o) {
    const sides = o.sides ?? 8, sub = o.sub ?? 1, src = o.pts, pts = []; const cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    if (sub > 1 && src.length > 2) { for (let i = 0; i < src.length - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub, p0 = src[Math.max(i - 1, 0)], p1 = src[i], p2 = src[i + 1], p3 = src[Math.min(i + 2, src.length - 1)]; pts.push([0, 1, 2].map((q) => cr(p0[q], p1[q], p2[q], p3[q], t))); } pts.push(src[src.length - 1]); } else pts.push(...src);
    const nP = pts.length, rf = typeof o.r === 'function' ? o.r : () => o.r, tan = pts.map((p, i) => unit(sub2(pts[Math.min(i + 1, nP - 1)], pts[Math.max(i - 1, 0)])));
    // parallel transport frames
    let up = Math.abs(tan[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = unit(cross(tan[0], up)); const fr = [];
    for (let i = 0; i < nP; i++) { if (i > 0) { const ax = cross(tan[i - 1], tan[i]), s = Math.hypot(...ax); if (s > 1e-8) { const k = [ax[0] / s, ax[1] / s, ax[2] / s], ang = Math.asin(Math.min(1, s)); u = rodrigues(u, k, ang); } } const w = unit(cross(tan[i], u)); fr.push([u, w]); }
    const rows = nP + (o.caps ? 2 : 0), rowPt = (i) => (o.caps ? Math.min(Math.max(i - 1, 0), nP - 1) : i), capR = (i) => (o.caps && (i === 0 || i === rows - 1) ? 0 : 1);
    return this.grid(rows, sides, (i, j) => { const k = rowPt(i), t = k / Math.max(1, nP - 1), r = rf(t) * capR(i), a = TAU * j / sides, c = Math.cos(a) * r, s = Math.sin(a) * r, [uu, ww] = fr[k]; return [pts[k][0] + uu[0] * c + ww[0] * s, pts[k][1] + uu[1] * c + ww[1] * s, pts[k][2] + uu[2] * c + ww[2] * s]; },
      { closed: true, part: o.part, shade: o.shade, flip: o.flip, crease: o.crease ?? 1.0, anim: o.anim, pivot: o.pivot });
  }
  /** An ellipsoid (a lamp lens, a mirror, a bulge). c: centre, r: [rx, ry, rz]. */
  blob(o) {
    const c = o.c ?? [0, 0, 0], r = o.r ?? [1, 1, 1], seg = o.seg ?? 10, rings = o.rings ?? Math.max(3, seg >> 1);
    return this.grid(rings + 1, seg, (i, j) => { const v = Math.PI * i / rings, a = TAU * j / seg, sv = Math.sin(v); return [c[0] + r[0] * Math.cos(v), c[1] + r[1] * sv * Math.cos(a), c[2] + r[2] * sv * Math.sin(a)]; }, { closed: true, part: o.part, shade: o.shade, flip: o.flip, crease: o.crease ?? 1, anim: o.anim, pivot: o.pivot });
  }
  /** A prism: a convex polygon [[x, y], ...] (counter-clockwise) extruded along +Z by `depth` from z0, with a bevel of `bevel` metres on both faces. */
  extrude(o) {
    const poly = o.poly, depth = o.depth, bv = Math.min(o.bevel ?? 0, depth * 0.45), z0 = o.z0 ?? 0, n = poly.length; let cx = 0, cy = 0; for (const p of poly) { cx += p[0]; cy += p[1]; } cx /= n; cy /= n;
    const insetP = (p) => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1, k = Math.max(0, 1 - bv / l); return [cx + dx * k, cy + dy * k]; };
    const rows = bv > 0 ? [[null, z0], [insetP, z0], [(p) => p, z0 + bv], [(p) => p, z0 + depth - bv], [insetP, z0 + depth], [null, z0 + depth]] : [[null, z0], [(p) => p, z0], [(p) => p, z0 + depth], [null, z0 + depth]];
    return this.grid(rows.length, n, (i, j) => { const [f, z] = rows[i]; if (!f) return [cx, cy, z]; const q = f(poly[j]); return [q[0], q[1], z]; }, { closed: true, part: o.part, shade: o.shade, flip: o.flip, crease: o.crease ?? 0.8, uv: o.uv, anim: o.anim, pivot: o.pivot });
  }
  /** A rounded box centred at c with sizes s = [sx, sy, sz] (an extrude of a rounded rectangle). */
  box(o) {
    const [sx, sy, sz] = o.s, c = o.c ?? [0, 0, 0], r = Math.min(o.round ?? Math.min(sx, sy) * 0.2, sx / 2, sy / 2), seg = o.seg ?? 3, poly = [];
    const corner = (cx2, cy2, a0) => { for (let k = 0; k <= seg; k++) { const a = a0 + (Math.PI / 2) * k / seg; poly.push([cx2 + Math.cos(a) * r, cy2 + Math.sin(a) * r]); } };
    corner(sx / 2 - r, sy / 2 - r, 0); corner(-sx / 2 + r, sy / 2 - r, Math.PI / 2); corner(-sx / 2 + r, -sy / 2 + r, Math.PI); corner(sx / 2 - r, -sy / 2 + r, Math.PI * 1.5);
    this.push(T.move(c[0], c[1], c[2] - sz / 2)); this.extrude({ poly, depth: sz, bevel: o.bevel ?? 0, part: o.part, shade: o.shade, uv: o.uv, anim: o.anim, pivot: o.pivot, crease: o.crease }); this.pop(); return this;
  }
  /** One flat quad from four corners (counter-clockwise seen from the front), with a uv rectangle on the trim sheet: plates, signs, destination boards. */
  quad(p0, p1, p2, p3, o = {}) {
    const rect = o.uv ?? [0, 0, 1, 1];
    return this.grid(2, 2, (i, j) => [[p0, p3], [p1, p2]][i][j], { part: o.part ?? this.st.part, shade: o.shade, flip: o.flip, uv: rect, out: null, anim: o.anim, pivot: o.pivot });
  }
  /** A flat disc (a shadow, a lamp face): radius r, normal +Y unless transformed. */
  disc(o) { const seg = o.seg ?? 12, r = o.r ?? 1; return this.grid(2, seg, (i, j) => { const a = TAU * j / seg; return i === 0 ? [0, 0, 0] : [Math.cos(a) * r, 0, Math.sin(a) * r]; }, { closed: true, part: o.part, shade: o.shade, flip: o.flip, out: [0, -1, 0], anim: o.anim, pivot: o.pivot, uv: [0, 0, 1, 1] }); }
  /** A wing / fin: sections of an airfoil along a span. o.span(t) -> [x (leading edge), y, z] of each root-to-tip station; chord(t), thick(t) (relative thickness), twist(t) radians; both surfaces closed. */
  wing(o) {
    const n = o.n ?? 8, ch = o.ch ?? 10, foil = (u, th) => { const t = th * 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4); return t; };   // NACA-style thickness
    return this.grid(n + 1, ch * 2, (i, j) => {
      const t = i / n, [lx, ly, lz] = o.span(t), c = o.chord(t), th = o.thick?.(t) ?? 0.12, tw = o.twist?.(t) ?? 0, k = j / ch, upper = k <= 1, u = upper ? k : 2 - k, uu = Math.min(Math.max(u, 0), 1), px = uu * c, py = (upper ? 1 : -1) * foil(uu, th) * c, cs = Math.cos(tw), sn = Math.sin(tw);
      return [lx + (px - c * 0.25) * cs - py * sn + c * 0.25, ly + (px - c * 0.25) * sn + py * cs, lz];
    }, { closed: true, part: o.part, shade: o.shade, flip: o.flip, crease: 0.4 });
  }
  /** Reserve nothing: finish into typed arrays. Welds vertices that are identical (position, normal, label, animation), splits the index list into opaque and blended triangles. */
  finish() {
    const nv = this.pos.length / 3, map = new Map(), remap = new Uint32Array(nv), keep = []; const q = (v, s) => Math.round(v * s);
    for (let v = 0; v < nv; v++) {
      const key = q(this.pos[3 * v], 4000) + ',' + q(this.pos[3 * v + 1], 4000) + ',' + q(this.pos[3 * v + 2], 4000) + ',' + q(this.nrm[3 * v], 60) + ',' + q(this.nrm[3 * v + 1], 60) + ',' + q(this.nrm[3 * v + 2], 60) + ',' + this.lab[v] + ',' + q(this.shd[v], 100) + ',' + this.pv[4 * v + 3] + (this.pv[4 * v + 3] ? ',' + q(this.pv[4 * v], 1000) + ',' + q(this.pv[4 * v + 1], 1000) + ',' + q(this.pv[4 * v + 2], 1000) : '') + ',' + q(this.uvs[2 * v], 500) + ',' + q(this.uvs[2 * v + 1], 500);
      let id = map.get(key); if (id === undefined) { id = keep.length; map.set(key, id); keep.push(v); } remap[v] = id;
    }
    const N = keep.length, pos = new Float32Array(N * 3), nrm = new Int8Array(N * 4), info = new Uint8Array(N * 4), pa = new Float32Array(N * 4), uv = new Uint16Array(N * 2); const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    keep.forEach((v, k) => {
      for (let a = 0; a < 3; a++) { const p = this.pos[3 * v + a]; pos[3 * k + a] = p; mn[a] = Math.min(mn[a], p); mx[a] = Math.max(mx[a], p); nrm[4 * k + a] = Math.round(clamp(this.nrm[3 * v + a], -1, 1) * 127); }
      info[4 * k] = this.lab[v]; info[4 * k + 1] = Math.round(clamp(this.shd[v], 0, 1) * 255); for (let a = 0; a < 4; a++) pa[4 * k + a] = this.pv[4 * v + a];
      uv[2 * k] = Math.round(clamp(this.uvs[2 * v], 0, 1) * 65535); uv[2 * k + 1] = Math.round(clamp(this.uvs[2 * v + 1], 0, 1) * 65535);
    });
    const op = [], gl = [], I = this.idx; for (let t = 0; t < I.length; t += 3) { const a = remap[I[t]], b = remap[I[t + 1]], c = remap[I[t + 2]]; if (a === b || b === c || a === c) continue; (TRANSPARENT.has(this.lab[I[t]]) ? gl : op).push(a, b, c); }
    const big = N > 65535, Idx = big ? Uint32Array : Uint16Array, idx = new Idx(op.length + gl.length); idx.set(op, 0); idx.set(gl, op.length);
    const parts = {}; for (let v = 0; v < N; v++) { const l = LABELS[info[4 * v]]; parts[l] = (parts[l] ?? 0) + 1; }
    return { pos, nrm, info, pa, uv, idx, groups: { opaque: [0, op.length], glass: [op.length, gl.length] }, bounds: { min: mn, max: mx }, tris: (op.length + gl.length) / 3, verts: N, sockets: this.sockets, parts };
  }
}
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function rodrigues(v, k, a) { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; }
