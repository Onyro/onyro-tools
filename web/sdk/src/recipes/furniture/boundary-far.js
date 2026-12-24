// The far tier of the field boundaries. up close they are stones, copes on edge and ferns, but past a few tens of metres the joints fall below a pixel and the wall shimmers into noise or drops out. This file draws that, cheaply, for any line (C14: one engine, two hosts): TIERS near (to nearMax, 60 m) the host's own stones; nothing of this file but the cell it sits in mid (nearMax to combMax, 120 m) a ribbon whose body is smooth and whose top is a COMB: a row of cope boxes, each its own length, height and slope (about 8 triangles a cope) far (combMax to coarseMax, 260 m) a smooth ribbon: battered faces, the cope's side and top as faces, about 10 triangles per station every 2.5 m coarse (beyond) the same ribbon merged into 96 m cells (one draw a cell, 4 m stations) The shader: stone by stone (courses, joints) while a course is wider than a pixel, then it settles to the wall's mean tone with the lichen, the dark cope row and the shadow side kept; the foot darkens into the verge. A wall narrower than a pixel is widened to one (min width, in the vertex shader) and drawn as a coverage (alpha hash), so a line of wall at 1 km neither shimmers nor vanishes. farBoundary(env, spec, o) -> { group, cells, tris, near (cellKey -> the near level's Group: a host puts its own meshes in), keyOf, dispose() } applyFarWalls(env, group, lines, o) a field system's walls (fs-walls) replaced by the tiers: the hook for fieldsystem-draw ribbonOf(spec, run, o) pure (no three): the typed arrays of one run's ribbon; wallCombOf for the teeth; spec.photo (a stone-photo.js id) lays the photographed stone's tone on the wall as ONE tap of the shared set (its coarse mips: mottle a hand to a forearm across, mean 1, so the fitted colour stays the mean); a wall with no photo has no tap (its own shader). spec: { kind: 'wall' | 'hedge', runs: [{ line: [[x, z],...] }], height, thickness, batter, ground(x, z), c1, c2 (linear stone), lichen 0..1, stoneSize, copes (bool), care, seed, leaf (linear, hedge), bank }
import { snowCoat } from '../../city/snow.js';
import { stonePhotoSet, photoTone, STONE_PHOTOS } from './stone-photo.js';
import { mulberry32 } from '../../attrs/noise.js';

const mul32 = (s) => mulberry32(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const vn = (seed) => { const h = (i) => { let n = (Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }; return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; }; };

export const FAR = { cell: 12, nearMax: 60, combMax: 120, coarse: 96, coarseMax: 260, step: 2.5, coarseStep: 4, minPx: 1.1 };

// ---------------------------------------------------------------- a run along the ground
/** a plan polyline cut into stations every `step` metres, its corners kept: [{ x, z, y, s, tx, tz, ax, az, m }]; (ax, az) the unit across (to the left of travel), m the miter's stretch at a corner */
export function stationsOf(line, step, ground, s0 = 0) {
  const raw = []; let acc = s0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [x0, z0] = line[k], [x1, z1] = line[k + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-4) continue;
    const n = Math.max(1, Math.ceil(L / step)), tx = (x1 - x0) / L, tz = (z1 - z0) / L;
    for (let i = 0; i < n; i++) raw.push({ x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n, s: acc + L * i / n, tx, tz, first: i === 0 });
    acc += L;
    if (k + 2 >= line.length) raw.push({ x: x1, z: z1, s: acc, tx, tz, first: false, last: true });
  }
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i]; let m = 1;
    if (r.first && i > 0) { const p = raw[i - 1], ax = p.tx + r.tx, az = p.tz + r.tz, l = Math.hypot(ax, az); if (l > 1e-4) { const nx = ax / l, nz = az / l; m = clamp(1 / Math.max(0.01, nx * r.tx + nz * r.tz), 1, 1.7); r.tx = nx; r.tz = nz; } }
    r.ax = -r.tz; r.az = r.tx; r.m = m; r.y = ground ? ground(r.x, r.z) : 0;
  }
  return raw;
}
/** where a distance s along a polyline falls: { x, z, tx, tz } */
function polyAt(line, acc, s) {
  let k = 0; while (k + 2 < acc.length && acc[k + 1] < s) k++;
  const [x0, z0] = line[k], [x1, z1] = line[k + 1], L = acc[k + 1] - acc[k] || 1, f = clamp((s - acc[k]) / L, 0, 1);
  return { x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, tx: (x1 - x0) / L, tz: (z1 - z0) / L };
}
const cumOf = (line) => { const a = [0]; for (let i = 1; i < line.length; i++) a.push(a[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); return a; };

// ---------------------------------------------------------------- the buffers
// per vertex: position, normal, aStrip (along metres, height above the foot, side -1..1, kind 0 body 1 cope side 2 top 3 hedge), aDir (across x, across z, the body's height: for the min-width widening and the shader)
class Buf {
  constructor() { this.P = []; this.N = []; this.A = []; this.D = []; this.I = []; }
  get n() { return this.P.length / 3; }
  v(x, y, z, nx, ny, nz, s, ym, sg, kind, ax, az, h) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.A.push(s, ym, sg, kind); this.D.push(ax, az, h); return this.n - 1; }
  /** a strip along the stations: the section edge (u0, y0) to (u1, y1) with its outward normal (nu, ny) in section space */
  strip(S, u0, y0, u1, y1, nu, ny, kind, H, hv = null) {
    const base = this.n;
    for (const st of S) {
      const k = hv ? hv(st) : 1;
      for (const [u, y] of [[u0, y0], [u1, y1]]) { const uu = u * st.m, yy = y * (y > 0.001 ? k : 1); this.v(st.x + st.ax * uu, st.y + yy, st.z + st.az * uu, st.ax * nu, ny, st.az * nu, st.s, yy, Math.sign(u) || 0, kind, st.ax, st.az, H * k); }
    }
    for (let i = 0; i + 1 < S.length; i++) { const a = base + 2 * i, b = a + 1, c = a + 2, d = a + 3; this.I.push(a, c, b, b, c, d); }
  }
  /** a flat convex polygon (3 to 5 points), fanned from its first; winding is fixed at the end by the normal */
  quad(p, nrm, s, kind, ax, az, H, sg) {
    const b = this.n; for (const q of p) this.v(q[0], q[1], q[2], nrm[0], nrm[1], nrm[2], s, q[3] ?? 0, q[4] ?? sg, kind, ax, az, H);
    for (let i = 1; i + 1 < p.length; i++) this.I.push(b, b + i, b + i + 1);
  }
  /** turn every triangle to face the way its vertices' normals do */
  fix() {
    const P = this.P, N = this.N, I = this.I;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx, d = gx * (N[a] + N[b] + N[c]) + gy * (N[a + 1] + N[b + 1] + N[c + 1]) + gz * (N[a + 2] + N[b + 2] + N[c + 2]);
      if (d < 0) { const x = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = x; }
    }
    return this;
  }
  merge(o) { const b = this.n; for (const k of ["P", "N", "A", "D"]) { const d = this[k], e = o[k]; for (let i = 0; i < e.length; i++) d.push(e[i]); } for (let i = 0; i < o.I.length; i++) this.I.push(o.I[i] + b); return this; }
  get tris() { return this.I.length / 3; }
}

/** the wall's section half-widths and heights from the spec: the foot half-width hf (a little inside the real body, so the stones of the near tier never z-fight it), the top's ht, the body to H, the copes' average rise ch */
const wallSec = (sp) => { const t = sp.thickness, hf = t / 2 * 0.97, ht = t / 2 * (1 - sp.batter) * 0.97; return { hf, ht, H: sp.height * 0.985, ch: sp.copes ? 0.24 : 0.04, hc: ht * 0.9 }; };

/** one run's smooth ribbon (far tier): battered faces, the cope's two sides and its top. buf: a Buf, or a new one */
function wallSmooth(sp, S, buf) {
  const { hf, ht, H, ch, hc } = wallSec(sp), nv = vn(sp.seed * 7 + 1), hv = (st) => 1 + 0.045 * (nv(st.s * 0.21) - 0.5) * 2, len = Math.hypot(H, hf - ht) || 1;
  buf.strip(S, -hf, 0, -ht, H, -H / len, (hf - ht) / len, 0, H, hv);
  buf.strip(S, ht, H, hf, 0, H / len, (hf - ht) / len, 0, H, hv);
  buf.strip(S, -ht, H, -hc, H + ch, -1, 0.0, 1, H, hv);
  buf.strip(S, hc, H + ch, ht, H, 1, 0.0, 1, H, hv);
  buf.strip(S, -hc, H + ch, hc, H + ch, 0, 1, 2, H, hv);
  return buf;
}
/** the mid tier's body: the same faces to the body's top, and a flat top (the comb stands on it) */
function wallBody(sp, S, buf) {
  const { hf, ht, H } = wallSec(sp), nv = vn(sp.seed * 7 + 1), hv = (st) => 1 + 0.045 * (nv(st.s * 0.21) - 0.5) * 2, len = Math.hypot(H, hf - ht) || 1;
  buf.strip(S, -hf, 0, -ht, H, -H / len, (hf - ht) / len, 0, H, hv);
  buf.strip(S, ht, H, hf, 0, H / len, (hf - ht) / len, 0, H, hv);
  buf.strip(S, -ht, H, ht, H, 0, 1, 2, H, hv);
  return buf;
}
/** the comb: a row of cope boxes on the body's top along a run, each its own length (0.06 to 0.16 m), height (to 0.4 m), slope, a few gone with neglect; the heights follow the same lumps as the body */
function wallComb(sp, run, ground, buf) {
  const { ht, H, hc } = wallSec(sp), line = run.line, acc = cumOf(line), total = acc[acc.length - 1], s0 = run.s0 ?? 0, rnd = mul32(sp.seed * 977 + Math.round(s0 * 13) + 5), nv = vn(sp.seed * 7 + 1), let_go = 1 - (sp.care ?? 0.6);
  let s = 0.02, runLeft = 0, lean = 0, tall = 0;
  while (s < total - 0.05) {
    if (runLeft-- <= 0) { runLeft = 3 + Math.floor(rnd() * 9); lean = (rnd() < 0.3 ? 0 : (rnd() - 0.5) * 0.7); tall = rnd() < 0.25 ? 0.07 * rnd() : 0; }
    const th = 0.09 + 0.13 * rnd() ** 1.3, mid = s + th / 2; s += th * (0.92 + 0.18 * rnd()); if (mid > total - 0.03) break;
    if (rnd() < 0.03 * let_go) continue;
    const q = polyAt(line, acc, mid), ax = -q.tz, az = q.tx, yb = H * (1 + 0.045 * (nv((s0 + mid) * 0.21) - 0.5) * 2) - 0.04, y0 = (ground ? ground(q.x, q.z) : 0) + yb;
    // a split slab stood on edge: a low front and back, a ridge between (the peaks of a dales wall's top), a lean from one end to the other
    const hA = 0.1 + 0.11 * rnd() + tall, hB = hA + (rnd() - 0.5) * 0.08, hR = Math.max(hA, hB) + 0.07 + 0.15 * rnd(), fr = -0.5 + rnd(), w = hc * (0.8 + 0.28 * rnd()), hl = th / 2, ex = ax * w, ez = az * w, tx = q.tx * hl, tz = q.tz * hl, sl = lean + (rnd() - 0.5) * 0.14;
    const c = (da, du, h) => [q.x + tx * da + q.tx * sl * h + ex * du, y0 + h, q.z + tz * da + q.tz * sl * h + ez * du, yb + h, Math.sign(du)];
    const A0 = c(-1, -1, 0), A1 = c(-1, 1, 0), B0 = c(1, -1, 0), B1 = c(1, 1, 0), At0 = c(-1, -1, hA), At1 = c(-1, 1, hA), Bt0 = c(1, -1, hB), Bt1 = c(1, 1, hB), Rt0 = c(fr, -1, hR), Rt1 = c(fr, 1, hR), nA = [-q.tx, 0, -q.tz], nB = [q.tx, 0, q.tz];
    const up = (a, b2, c2) => { const u = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], v = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n[1] < 0 ? n.map((x) => -x / l) : n.map((x) => x / l); };
    buf.quad([At0, At1, Rt1, Rt0], up(At0, At1, Rt1), mid, 2, ax, az, H, 0);
    buf.quad([Rt0, Rt1, Bt1, Bt0], up(Rt0, Rt1, Bt1), mid, 2, ax, az, H, 0);
    buf.quad([A0, B0, Bt0, Rt0, At0], [-ax, 0, -az], mid, 1, ax, az, H, -1);
    buf.quad([B1, A1, At1, Rt1, Bt1], [ax, 0, az], mid, 1, ax, az, H, 1);
    buf.quad([A1, A0, At0, At1], nA, mid, 1, ax, az, H, 0);
    buf.quad([B0, B1, Bt1, Bt0], nB, mid, 1, ax, az, H, 0);
  }
  return buf;
}

/** a hedge's ribbon: a lumpy rounded body (section from the field system's own hedge, smooth normals), its height and width wandering along the run */
function hedgeRibbon(sp, S, buf) {
  const SEC = [[-1, -0.1, -1, -0.2], [-1, 0.42, -1, 0.15], [-0.78, 0.82, -0.7, 0.7], [-0.25, 1, -0.2, 1], [0.25, 1, 0.2, 1], [0.78, 0.82, 0.7, 0.7], [1, 0.42, 1, 0.15], [1, -0.1, 1, -0.2]];
  const n1 = vn(sp.seed * 11 + 3), n2 = vn(sp.seed * 13 + 9), n3 = vn(sp.seed * 17 + 5), base = buf.n, W = sp.thickness, Hh = sp.height, bank = sp.bank ?? 0;
  for (const st of S) {
    const h = Hh * (0.9 + 0.2 * (n1(st.s * 0.08) - 0.5) * 2) + 0.28 * (n2(st.s * 0.9) - 0.5) * 2 + 0.1 * (n3(st.s * 3.1) - 0.5) * 2, w = W * (0.88 + 0.24 * n2(st.s * 0.17));
    for (const [sx, sy, onx, ony] of SEC) {
      const u = sx * w / 2 * st.m, y = sy * h + (sy < 0 ? -0.2 : 0) + bank, nl = Math.hypot(onx, ony) || 1;
      buf.v(st.x + st.ax * u, st.y + y, st.z + st.az * u, st.ax * onx / nl, ony / nl, st.az * onx / nl, st.s, Math.max(0, y), Math.sign(sx), 3, st.ax, st.az, h);
    }
  }
  const m = SEC.length; for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k + 1 < m; k++) { const a = base + i * m + k, b = a + 1, c = a + m, d = c + 1; buf.I.push(a, c, b, b, c, d); }
  return buf;
}

/** the arrays of one run's ribbon: o.tier 'smooth' | 'comb' (a wall's body and its teeth; a hedge is one ribbon either way), o.step */
export function ribbonOf(spec, run, o = {}) {
  const step = o.step ?? (o.tier === 'comb' ? 1.2 : FAR.step), buf = new Buf(), ground = run.ground ?? spec.ground, S = stationsOf(run.line, spec.kind === 'hedge' ? Math.min(step, 1.5) : step, ground, run.s0 ?? 0);
  if (S.length < 2) return buf;
  if (spec.kind === 'hedge') hedgeRibbon(spec, S, buf);
  else if (o.tier === 'comb') { wallBody(spec, S, buf); if (spec.copes) wallComb(spec, run, ground, buf); }
  else wallSmooth(spec, S, buf);
  return buf.fix();
}

// ---------------------------------------------------------------- a geometry cut into cells
/** a BufferGeometry split by the plan cell of each triangle's centre: Map(key -> BufferGeometry), every attribute copied (compacted); keyOf(cx, cz) -> a string */
export function splitGeometry(THREE, geo, keyOf) {
  const idx = geo.index.array, P = geo.attributes.position, by = new Map(), names = Object.keys(geo.attributes);
  for (let t = 0; t < idx.length; t += 3) {
    const cx = (P.getX(idx[t]) + P.getX(idx[t + 1]) + P.getX(idx[t + 2])) / 3, cz = (P.getZ(idx[t]) + P.getZ(idx[t + 1]) + P.getZ(idx[t + 2])) / 3, k = keyOf(cx, cz);
    let a = by.get(k); if (!a) by.set(k, (a = [])); a.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const out = new Map();
  for (const [k, tri] of by) {
    const map = new Map(), I = new Array(tri.length); let m = 0; for (let i = 0; i < tri.length; i++) { const v = tri[i]; let q = map.get(v); if (q === undefined) { q = m++; map.set(v, q); } I[i] = q; }
    const g = new THREE.BufferGeometry();
    for (const nm of names) { const at = geo.attributes[nm], sz = at.itemSize, arr = new Float32Array(m * sz); for (const [v, q] of map) for (let c = 0; c < sz; c++) arr[q * sz + c] = at.array[v * sz + c]; g.setAttribute(nm, new THREE.BufferAttribute(arr, sz)); }
    g.setIndex(new THREE.BufferAttribute(m > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); out.set(k, g);
  }
  return out;
}
const toGeometry = (THREE, b) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3)); g.setAttribute('aStrip', new THREE.Float32BufferAttribute(b.A, 4)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(b.D, 3));
  g.setIndex(new THREE.BufferAttribute(b.n > 65535 ? Uint32Array.from(b.I) : Uint16Array.from(b.I), 1)); return g;
};

// ---------------------------------------------------------------- the shader
/**
 * The far wall's (or hedge's) material: one per host, shared by every tier. env { THREE, TSL }; o { kind, c1, c2 (linear stone: lit, shaded), lichen, stoneSize, leaf (hedge, linear), width (the foot's metres, for the min-width coverage), minPx, seed, snow }.
 * Resolved while a course is wider than a pixel (the joints dark, the stones their own tones), the wall's mean tone beyond it; the cope row dark, the top pale, the foot into the verge.
 */
export function farMaterial(env, o = {}) {
  const { THREE, TSL } = env, { float, vec3, vec4, mix, clamp: cl, smoothstep, floor, fract, sin, abs, min, max, length, mx_noise_float, positionWorld, positionLocal, cameraPosition, cameraProjectionMatrix, screenSize, attribute, modelWorldMatrix, uniform } = TSL;
  const hedge = o.kind === 'hedge', c1 = o.c1 ?? [0.42, 0.4, 0.34], c2 = o.c2 ?? [0.24, 0.23, 0.2], minPx = o.minPx ?? FAR.minPx, sd = uniform((o.seed ?? 1) * 1.37);   // what differs between two walls (colours, seed, width, course height, lichen) is a uniform, so every wall in a scene shares one shader program
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0 }), A = attribute('aStrip', 'vec4'), D = attribute('aDir', 'vec3'), P11 = cameraProjectionMatrix.element(1).y, scrH = screenSize.y;
  const pixAt = (p) => length(p.sub(cameraPosition)).mul(2).div(P11.mul(scrH));
  // the vertex: stretched across the wall to one pixel (never thinner), by its side
  const W0 = uniform(o.width ?? 0.6), pw0 = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, extra = max(float(0), pixAt(pw0).mul(minPx).sub(W0)).mul(0.5);
  mat.positionNode = positionLocal.add(vec3(D.x, 0, D.y).mul(A.z.mul(extra)));
  const Pw = positionWorld, pix = pixAt(Pw).toVar(), h1 = (a, b) => fract(sin(a.mul(12.9898).add(b.mul(78.233)).add(sd)).mul(43758.5453)), kind = A.w, up = A.y, along = A.x;
  const res = (period) => { const P = typeof period === 'number' ? float(period) : period; return float(1).sub(smoothstep(P.mul(0.15), P.mul(0.45), pix)); };   // a feature of this size is drawn while it is wider than about 2 pixels and gone by 1 (so nothing shimmers)
  let col;
  if (hedge) {
    const leaf = o.leaf ?? [0.12, 0.2, 0.06], L = uniform(new THREE.Color(...leaf)), dark = L.mul(0.42), tip = L.mul(vec3(1.45, 1.4, 1.1)).add(0.04);
    const l1 = mx_noise_float(Pw.mul(2.3)).add(mx_noise_float(Pw.mul(5.9).add(1.3)).mul(0.45)), lo = mx_noise_float(Pw.mul(0.35).add(3.3)), r1 = res(0.5);
    const leafy = mix(smoothstep(-0.2, 0.7, lo).mul(0.5).add(0.25), smoothstep(-0.25, 0.55, l1), r1), top = smoothstep(0.35, 1, up.div(max(D.z, 0.5)));
    col = mix(dark, L, leafy).mul(0.78).add(mix(vec3(0), tip.sub(L).mul(0.8), smoothstep(0.45, 0.95, l1.mul(r1).add(lo.mul(float(1).sub(r1)))).mul(top).mul(0.7)));
    col = col.mul(smoothstep(-0.05, 0.7, up.div(max(D.z, 0.5))).mul(0.55).add(0.45)).mul(float(1).add(mx_noise_float(Pw.mul(0.07).add(9.1)).mul(0.16)));
  } else {
    const PH = STONE_PHOTOS[o.photo], pt = PH ? photoTone(env, stonePhotoSet(THREE, TSL, PH.set), TSL.vec2(along, up), { scale: PH.scale * 2.2, mix: o.photoMix ?? 0.6 }) : null;   // along the wall and up it, in metres
    const cH = uniform(0.19 * (o.stoneSize ?? 1)), C1 = uniform(new THREE.Color(...c1)), C2 = uniform(new THREE.Color(...c2)), mean = C1.add(C2).mul(0.5).mul(0.94), rJ = res(cH).toVar(), rC = res(0.16).toVar();
    // the courses and the stones in them (the same hash as the field system's strip, so a neighbouring tier's stones are not the same stones but the same kind)
    const u2 = up.add(sin(along.mul(1.3)).mul(0.035)).add(sin(along.mul(3.7).add(1.1)).mul(0.015)), course = floor(u2.div(cH)).toVar(), fu = fract(u2.div(cH));
    const len = float(0.26).add(h1(course, float(3.1)).mul(0.34)), a2 = along.add(h1(course, float(7.7)).mul(0.6)), sid = floor(a2.div(len)).toVar(), fa = fract(a2.div(len)), tone = h1(sid, course).toVar();
    const edge = min(min(fa.mul(len), float(1).sub(fa).mul(len)), min(fu, float(1).sub(fu)).mul(cH)), joint = smoothstep(0.004, 0.022, edge);
    const detail = mix(C2, C1, tone.mul(0.7).add(0.15)).mul(float(0.84).add(mx_noise_float(Pw.mul(6.1)).mul(0.16))).mul(mix(float(0.3), float(1), joint));
    const big = mx_noise_float(Pw.mul(0.22).add(1.7)).mul(0.5).add(0.5), streak = mx_noise_float(Pw.mul(vec3(0.9, 3.2, 0.9)).add(5.1)), body0raw = mix(mean.mul(mix(float(0.8), float(1.12), big)).mul(float(1).add(streak.mul(0.2).mul(res(0.8)))), detail, rJ);
    const body0 = pt ? body0raw.mul(pt) : body0raw;
    // lichen: pale yellow-grey crust on the lit faces, patches of one stone at hand, broad washes beyond
    const lichenA = uniform(o.lichen ?? 0.5), crust = smoothstep(0.45, 0.8, mx_noise_float(Pw.mul(1.3).add(2.2))).mul(smoothstep(0.35, 0.9, h1(sid, course.add(5)))), wash = smoothstep(0.3, 0.75, mx_noise_float(Pw.mul(0.35).add(2.2))).mul(0.6), li = mix(wash, crust, rJ).mul(lichenA);
    const lichenC = vec3(0.66, 0.64, 0.46).mul(cl(mean.x.div(0.32), 0.6, 1.5));
    const body = mix(body0, mix(body0, lichenC.mul(0.7), 0.5), li.mul(0.55));
    // the copes: the row under the top's edge dark where the stones part, the top pale; at a distance one dark band and a light line
    const copeLight = mean.mul(1.38), pitch = float(0.16), ca = fract(along.div(pitch).add(h1(floor(along.div(pitch)), float(2)).mul(0.25))), capJ = smoothstep(0.0, 0.18, min(ca, float(1).sub(ca))), cj = mix(float(0.7), capJ, rC);
    const side = mix(mean.mul(0.64), mean.mul(mix(float(0.3), float(0.92), cj)), rC), topC = mix(copeLight, copeLight.mul(mix(float(0.55), float(1), cj)), rC);
    const isTop = smoothstep(1.5, 2.5, kind), isSide = smoothstep(0.5, 1.5, kind).mul(float(1).sub(isTop));
    const ao = mix(float(0.74), float(1), smoothstep(0.0, 0.3, max(D.z.sub(up), float(0)))), foot = float(1).sub(smoothstep(0.0, 0.32, up));
    const bodyL = body.mul(ao), faceC = mix(mix(bodyL, side, isSide), topC, isTop);
    col = mix(faceC, mix(faceC, vec3(0.12, 0.17, 0.07), 0.55), foot.mul(0.55).mul(float(1).sub(isTop)));
  }
  const TONE = uniform(o.tone ?? 1); mat.userData.tone = TONE;   // the whole colour, so a host can set the far tier to the near tier's measured brightness (the stage does)
  mat.colorNode = vec4(col.mul(TONE), 1);
  // a stretched wall is a coverage, not a thicker wall: the share of the pixel it really fills, as a hash of the object (not the screen), so it does not crawl
  const cover = cl(W0.div(max(W0, pix.mul(minPx))), 0.4, 1); mat.alphaHash = true; mat.opacityNode = cover;
  if (o.snow !== false) snowCoat(env, mat);
  return mat;
}

// ---------------------------------------------------------------- the tiers as a tree of LODs
/**
 * The far tiers for a boundary: cells of o.cell m on the plan, each a THREE.LOD { near (0), comb (nearMax), smooth (combMax) }, and above them cells of o.coarse m: { the fine cells, a merged smooth ribbon from o.coarseMax }.
 * A wall draws the comb in the mid tier; a hedge's ribbon is the same everywhere beyond the near tier. o.near false: no near level (the field system, whose own stones stand within 45 m): the comb from 0.
 * Returns { group, cells: Map(key -> { lod, near: Group }), keyOf(x, z), cellCentre(key), tris: { comb, smooth, coarse }, material, dispose() }.
 */
export function farBoundary(env, spec, o = {}) {
  const { THREE } = env, K = { ...FAR, ...o }, nearLevel = o.near !== false, keyOf = (x, z) => `${Math.floor(x / K.cell)},${Math.floor(z / K.cell)}`, ck = (key) => { const [i, j] = key.split(',').map(Number); return [(i + 0.5) * K.cell, (j + 0.5) * K.cell]; };
  const material = o.material ?? farMaterial(env, { kind: spec.kind, c1: spec.c1, c2: spec.c2, lichen: spec.lichen, stoneSize: spec.stoneSize, leaf: spec.leaf, width: spec.kind === 'hedge' ? spec.thickness : spec.thickness * 0.97, seed: spec.seed, minPx: K.minPx, photo: spec.photo, photoMix: spec.photoMix });
  const geos = [], tris = { comb: 0, smooth: 0, coarse: 0 }, wall = spec.kind === 'wall', build = (tier, step) => { const b = new Buf(); for (const r of spec.runs) b.merge(ribbonOf(spec, r, { tier, step })); return b; };
  const smooth = build('smooth', K.step), coarseB = build('smooth', K.coarseStep), built = { comb: 0 };
  tris.smooth = smooth.tris; tris.coarse = coarseB.tris;
  const smoothCells = splitGeometry(THREE, toGeometry(THREE, smooth), keyOf), keys = new Set([...smoothCells.keys()]);
  const mesh = (g, c, shadow, name = 'boundary-far') => { g.translate(-c[0], 0, -c[1]); g.computeBoundingSphere(); g.computeBoundingBox(); geos.push(g); const m = new THREE.Mesh(g, material); m.castShadow = shadow; m.receiveShadow = true; m.name = name; return m; };
  const coarseKey = (x, z) => `${Math.floor(x / K.coarse)},${Math.floor(z / K.coarse)}`, cc = (key) => { const [i, j] = key.split(',').map(Number); return [(i + 0.5) * K.coarse, (j + 0.5) * K.coarse]; };
  const coarseCells = splitGeometry(THREE, toGeometry(THREE, coarseB), coarseKey), group = new THREE.Group(), cells = new Map(), outer = new Map(); group.name = 'boundary-far-tiers';
  const outerOf = (key) => { let o2 = outer.get(key); if (!o2) { const c = cc(key), lod = new THREE.LOD(), fine = new THREE.Group(); fine.name = 'fine'; lod.position.set(c[0], 0, c[1]); lod.addLevel(fine, 0); o2 = { lod, fine, c }; outer.set(key, o2); } return o2; };
  // the comb is built the first time a cell shows it (LOD.update runs before the renderer descends into a LOD's children, so a mesh added there draws in the same frame): the wall's teeth
  // for the cell's rectangle only (its runs clipped, 0.3 m past the edge so the body overlaps its neighbour's), never for a stretch the camera has not come within the mid tier of
  const combInto = (key, c, holder) => {
    const x0 = c[0] - K.cell / 2 - 0.3, x1 = c[0] + K.cell / 2 + 0.3, z0 = c[1] - K.cell / 2 - 0.3, z1 = c[1] + K.cell / 2 + 0.3, b = new Buf();
    for (const r of spec.runs) for (const piece of clipRun(r, x0, z0, x1, z1)) b.merge(ribbonOf(spec, piece, { tier: 'comb', step: 1.2 }));
    if (!b.n) return; built.comb += b.tris; tris.comb = built.comb; holder.add(mesh(toGeometry(THREE, b), c, true, 'boundary-far-comb'));
  };
  const lodOf = (key, c, o2, levels) => {
    const lod = new THREE.LOD(); lod.position.set(c[0] - o2.c[0], 0, c[1] - o2.c[1]);
    for (const [obj, d] of levels) lod.addLevel(obj, d);
    o2.fine.add(lod); return lod;
  };
  for (const key of keys) {
    const c = ck(key), o2 = outerOf(coarseKey(c[0], c[1])), near = new THREE.Group(), levels = []; near.name = 'near';
    let combG = null; if (wall) { combG = new THREE.Group(); combG.name = 'comb'; }
    const smoothM = mesh(smoothCells.get(key), c, false), nearSmooth = wall ? null : smoothM;
    if (nearLevel) levels.push([near, 0]);
    if (wall) levels.push([combG, nearLevel ? K.nearMax : 0]); else if (!nearLevel) levels.push([smoothM, 0]);
    if (nearLevel && !wall) levels.push([smoothM, K.nearMax]);
    if (wall) levels.push([smoothM, K.combMax]);
    const lod = lodOf(key, c, o2, levels);
    if (wall) { let done = false; const upd = lod.update.bind(lod); lod.update = (camera) => { upd(camera); if (!done && combG.visible) { done = true; combInto(key, c, combG); } }; }
    cells.set(key, { lod, near, c });
  }
  for (const [key, g] of coarseCells) { const o2 = outerOf(key); const m = mesh(g, o2.c, false); m.receiveShadow = false; o2.lod.addLevel(m, K.coarseMax); }
  // a cell of the host's own (a gateway's posts, a heap in a gap) where the ribbon has none: its near level, nothing beyond the near tier
  const cellFor = (key) => {
    let c = cells.get(key); if (c) return c;
    const ce = ck(key), near = new THREE.Group(); near.name = 'near';
    const o2 = outerOf(coarseKey(ce[0], ce[1])), lod = lodOf(key, ce, o2, [[near, 0], [new THREE.Group(), K.nearMax]]); c = { lod, near, c: ce }; cells.set(key, c); if (!o2.lod.parent) group.add(o2.lod); return c;
  };
  for (const o2 of outer.values()) group.add(o2.lod);
  return { group, cells, cellFor, keyOf, cellCentre: ck, tris, built, material, outer, dispose() { for (const g of geos) g.dispose(); if (!o.material) material.dispose(); group.removeFromParent(); } };
}

/** a run's pieces inside a rectangle (Liang-Barsky on each segment, consecutive pieces joined): [{ line, s0 (the distance along the whole run where the piece starts), ground }] */
function clipRun(run, x0, z0, x1, z1) {
  const line = run.line, acc = cumOf(line), out = []; let cur = null;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], dx = bx - ax, dz = bz - az, L = acc[k + 1] - acc[k]; let t0 = 0, t1 = 1, out_ = false;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) {
      if (p === 0) { if (q < 0) { out_ = true; break; } continue; }
      const r = q / p; if (p < 0) { if (r > t1) { out_ = true; break; } if (r > t0) t0 = r; } else { if (r < t0) { out_ = true; break; } if (r < t1) t1 = r; }
    }
    if (out_ || t1 - t0 < 1e-6) { cur = null; continue; }
    const P1 = [ax + dx * t1, az + dz * t1];
    if (cur && t0 === 0) cur.line.push(P1); else { cur = { line: [[ax + dx * t0, az + dz * t0], P1], s0: acc[k] + t0 * L, ground: run.ground }; out.push(cur); }
    if (t1 < 1) cur = null;
  }
  return out.filter((p) => cumOf(p.line).pop() > 0.05);
}

// ---------------------------------------------------------------- the field system's walls
/**
 * Replace a field system's strip walls (fieldsystem-draw's mesh 'fs-walls') by these tiers: group = D.group, lines = F.walls ([{ pts: [[x, y, z], ...] }]); o { start: [x, z], nearW (the field system's own stones: 45), heightAt, stone: { c1, c2, lichen } }.
 * The strip's mesh is removed and disposed; the tiers carry the walls out to the horizon (the comb from the start's stones outward). Returns the farBoundary result.
 */
export function applyFarWalls(env, group, lines, o = {}) {
  const old = group.getObjectByName('fs-walls'); if (old) { old.removeFromParent(); old.geometry?.dispose(); old.material?.dispose?.(); }
  // a run's ground: its own points' heights, interpolated along the nearest segment (the field system hands each point its y)
  const gy = (pts) => (x, z) => { let b = 1e18, y = pts[0][1]; for (let i = 0; i + 1 < pts.length; i++) { const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[2] - p[2], l2 = dx * dx + dz * dz || 1, f = clamp(((x - p[0]) * dx + (z - p[2]) * dz) / l2, 0, 1), ex = p[0] + dx * f - x, ez = p[2] + dz * f - z, d = ex * ex + ez * ez; if (d < b) { b = d; y = p[1] + (q[1] - p[1]) * f; } } return y; };
  const runs = []; for (const L of lines) { if (!L.pts || L.pts.length < 2) continue; runs.push({ line: L.pts.map((p) => [p[0], p[2]]), ground: typeof o.heightAt === 'function' ? o.heightAt : gy(L.pts) }); }
  const st = o.stone ?? {}, spec = { kind: 'wall', runs, height: 1.2, thickness: 0.78, batter: 0.42, c1: st.c1 ?? [0.46, 0.43, 0.36], c2: st.c2 ?? [0.26, 0.25, 0.21], lichen: st.lichen ?? 0.5, photo: st.photo ?? null, photoMix: st.photoMix ?? 0.6, stoneSize: 1, copes: true, care: 0.6, seed: o.seed ?? 5 };
  const far = farBoundary(env, spec, { near: false, ...(o.tiers ?? {}) }); group.add(far.group); return far;
}
