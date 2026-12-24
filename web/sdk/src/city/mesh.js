// MeshBuilder: grows typed arrays with the vertex format the city materials read. Pure JS (no three.js), so a Worker builds a chunk and posts the buffers.
//   position  float32 x3     12 B
//   cn        snorm8   x4      4 B   the face normal (x, y, z) and the building's weathering code (w: weatherCode below; 0 when nothing aged it)
//   fuv       float32 x2       8 B   facade coordinates: (bays along the wall, floors up the wall) on walls; (kind, 0) on slabs; (along, across) in metres on road ribbons; props: (part, height weight)
//   info      unorm8   x4      4 B   (kind*32 + style, building seed, bay width code, floor height code)   kind: 0 wall, 1 roof, 2 plain (parapet, clutter), 3 awning, 4 old wall, 5 blank wall, 6 banded wall, 7 one Library material (style: its slot, sdk/src/shading/arch.js)
// 28 bytes a vertex. A 128 m chunk of city is a few thousand vertices.
import { hashFloats, hashBytes } from './rng.js';
import { earClip } from './geom.js';

export const KIND = { wall: 0, roof: 1, plain: 2, awning: 3, old: 4, blank: 5, banded: 6, mat: 7 };      // old: a wall drawn with the old town's openings (old-facade.js); blank: the old wall's masonry with no openings (churches and towers: landmarks.js draws its own); banded: blank masonry in courses of two colours (Siena's black and white marble, Dutch brick with stone bands)
export const bayCode = (m) => Math.round(Math.min(Math.max((m - 2) / 4, 0), 1) * 255), bayOf = (c) => 2 + (c / 255) * 4;
export const floorCode = (m) => Math.round(Math.min(Math.max((m - 2.5) / 2.5, 0), 1) * 255), floorOf = (c) => 2.5 + (c / 255) * 2.5;

/*
 * a building's weathering as the byte all its vertices carry in cn.w: how weathered (its age, its neglect and the damp: 0..15) x 8 plus how damp (0..7: moss and algae
 * where it is damp, lichen and soot where it is not); the facade shader reads it back (facade.js, wA and wD). 0, the default, leaves every surface as it was.
 */
export function weatherCode(at) {
  if (!at || at.age === undefined) return 0; const c = (v) => Math.min(Math.max(+v || 0, 0), 1), wet = c(c(at.wet ?? 0.25) + (at.climate === 'wet' ? 0.15 : at.climate === 'hot' ? -0.15 : 0));
  return Math.round(c(0.55 * c(at.age) + 0.3 * c(at.care ?? 0.3) + 0.15 * wet) * 15) * 8 + Math.round(wet * 7);
}

export class MeshBuilder {
  constructor(capacity = 2048) {
    const cap = capacity; this.capN = cap; this.nv = 0; this.ni = 0; this.pos = new Float32Array(cap * 3); this.cn = new Int8Array(cap * 4); this.fuv = new Float32Array(cap * 2); this.info = new Uint8Array(cap * 4); this.idx = new Uint32Array(cap * 3);
    this.prims = null; this.v0 = 0; this.i0 = 0; this.wk = 0; this.minY = Infinity; this.maxY = -Infinity; this.b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  }
  /** Empty the builder and keep its arrays (a builder is cheap to reuse, expensive to allocate). */
  reset() { this.nv = 0; this.ni = 0; this.v0 = 0; this.i0 = 0; this.prims = null; this.heat = null; this.b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; return this; }
  /** a heat source (a chimney top: x, y, z, radius) the snow melts round (sdk/src/city/snow.js) */
  addHeat(x, y, z, r) { (this.heat ??= []).push(x, y, z, r); }
  #grow(nv, ni) {
    if (this.nv + nv > this.capN) { const c = Math.max(this.capN * 2, this.nv + nv); const g = (A, k) => { const a = new A.constructor(c * k); a.set(A.subarray(0, this.nv * k)); return a; }; this.pos = g(this.pos, 3); this.cn = g(this.cn, 4); this.fuv = g(this.fuv, 2); this.info = g(this.info, 4); this.capN = c; }
    if (this.ni + ni > this.idx.length) { const a = new Uint32Array(Math.max(this.idx.length * 2, this.ni + ni)); a.set(this.idx.subarray(0, this.ni)); this.idx = a; }
  }
  /** Start recording a primitive (building, slab, ribbon, prop) for hashing: begin(), add geometry, end(id) -> hash. */
  begin() { this.v0 = this.nv; this.i0 = this.ni; }
  /** Close the primitive started by begin(); with `prims` switched on (a list) it records [id, hash of its geometry], and the hash is returned either way. */
  end(id = 0) {
    if (!this.prims) return 0;
    let h = hashFloats(this.pos.subarray(this.v0 * 3, this.nv * 3));
    h = hashBytes(this.cn.subarray(this.v0 * 4, this.nv * 4), h); h = hashFloats(this.fuv.subarray(this.v0 * 2, this.nv * 2), h); h = hashBytes(this.info.subarray(this.v0 * 4, this.nv * 4), h);
    const loc = new Uint32Array(this.ni - this.i0); for (let k = this.i0; k < this.ni; k++) loc[k - this.i0] = this.idx[k] - this.v0; h = hashBytes(loc, h);   // indices relative to the primitive: independent of what came before it
    this.prims.push([id, h]); return h;
  }
  /** Append a finished slice (the output of finish(), kept in a cache) without re-deriving it. */
  append(m) {
    this.#grow(m.nv, m.ni); const v0 = this.nv;
    this.pos.set(m.pos, v0 * 3); this.cn.set(m.cn, v0 * 4); this.fuv.set(m.fuv, v0 * 2); this.info.set(m.info, v0 * 4);
    for (let k = 0; k < m.ni; k++) this.idx[this.ni + k] = m.idx[k] + v0;
    this.nv += m.nv; this.ni += m.ni; const b = m.bounds; for (let q = 0; q < 3; q++) { if (b[q] < this.b[q]) this.b[q] = b[q]; if (b[q + 3] > this.b[q + 3]) this.b[q + 3] = b[q + 3]; }
  }
  /** The vertices and triangles added since begin() (or all of them), as a standalone slice (for a cache). */
  slice(whole = false) {
    const v0 = whole ? 0 : this.v0, i0 = whole ? 0 : this.i0, nv = this.nv - v0, ni = this.ni - i0, idx = new Uint32Array(ni); for (let k = 0; k < ni; k++) idx[k] = this.idx[i0 + k] - v0;
    const pos = this.pos.slice(v0 * 3, this.nv * 3), b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let k = 0; k < nv; k++) for (let q = 0; q < 3; q++) { const x = pos[k * 3 + q]; if (x < b[q]) b[q] = x; if (x > b[q + 3]) b[q + 3] = x; }
    return { nv, ni, pos, cn: this.cn.slice(v0 * 4, this.nv * 4), fuv: this.fuv.slice(v0 * 2, this.nv * 2), info: this.info.slice(v0 * 4, this.nv * 4), idx, bounds: b };
  }
  /** One vertex; returns its index. */
  v(x, y, z, nx, ny, nz, u, w, i0, i1, i2, i3) {
    this.#grow(1, 0); const k = this.nv++, p = k * 3, q = k * 4;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.cn[q] = Math.round(nx * 127); this.cn[q + 1] = Math.round(ny * 127); this.cn[q + 2] = Math.round(nz * 127); this.cn[q + 3] = this.wk;
    this.fuv[k * 2] = u; this.fuv[k * 2 + 1] = w; this.info[q] = i0; this.info[q + 1] = i1; this.info[q + 2] = i2; this.info[q + 3] = i3;
    if (x < this.b[0]) this.b[0] = x; if (y < this.b[1]) this.b[1] = y; if (z < this.b[2]) this.b[2] = z; if (x > this.b[3]) this.b[3] = x; if (y > this.b[4]) this.b[4] = y; if (z > this.b[5]) this.b[5] = z;
    return k;
  }
  tri(a, b, c) { this.#grow(0, 3); this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  /** A quad a-b-c-d given counter-clockwise as seen from outside. */
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // ---------------------------------------------------------------- shapes
  /** A vertical wall from A to B (outward normal to the right of A->B for a counter-clockwise footprint), `bays` bays long, y0..y1, with facade coordinates. */
  wall(ax, az, bx, bz, y0, y1, bays, uOff, fh, info) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L, f0 = y0 / fh, f1 = y1 / fh;
    const a = this.v(ax, y0, az, nx, 0, nz, uOff, f0, info[0], info[1], info[2], info[3]), b = this.v(bx, y0, bz, nx, 0, nz, uOff + bays, f0, info[0], info[1], info[2], info[3]);
    const c = this.v(bx, y1, bz, nx, 0, nz, uOff + bays, f1, info[0], info[1], info[2], info[3]), d = this.v(ax, y1, az, nx, 0, nz, uOff, f1, info[0], info[1], info[2], info[3]);
    this.tri(a, c, b); this.tri(a, d, c);
  }
  /** A flat horizontal polygon (counter-clockwise by the shoelace rule) at height y facing up, triangulated by ear clipping. fuv = (x, z) in metres (the roof shader reads world position anyway). */
  cap(p, y, info, fu = 0, fw = 0) {
    const n = p.length >> 1, t = earClip(p), base = this.nv;
    for (let i = 0; i < n; i++) this.v(p[2 * i], y, p[2 * i + 1], 0, 1, 0, fu, fw, info[0], info[1], info[2], info[3]);
    for (let k = 0; k < t.length; k += 3) this.tri(base + t[k], base + t[k + 2], base + t[k + 1]);
  }
  /** A flat quad with its own normal (a roof slope, an awning): corners given counter-clockwise seen from the side the normal points to. */
  flatQuad(p0, p1, p2, p3, info, fu = 0, fw = 0) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const a = this.v(p0[0], p0[1], p0[2], nx, ny, nz, fu, fw, ...info), b = this.v(p1[0], p1[1], p1[2], nx, ny, nz, fu, fw, ...info), c = this.v(p2[0], p2[1], p2[2], nx, ny, nz, fu, fw, ...info), d = this.v(p3[0], p3[1], p3[2], nx, ny, nz, fu, fw, ...info);
    this.quad(a, b, c, d);
  }
  flatTri(p0, p1, p2, info) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    this.tri(this.v(p0[0], p0[1], p0[2], nx, ny, nz, 0, 0, ...info), this.v(p1[0], p1[1], p1[2], nx, ny, nz, 0, 0, ...info), this.v(p2[0], p2[1], p2[2], nx, ny, nz, 0, 0, ...info));
  }
  /** A box (no bottom): centre (cx, cz), sizes (sx, sz) rotated by yaw, from y0 up to y1. fuv is constant (part, w): props read the part id, so it must not vary over a face. Rooftop units, cars, lamp heads. */
  box(cx, cz, sx, sz, yaw, y0, y1, info, part = 0, w = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2, P = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
    for (let i = 0; i < 4; i++) {   // P0 -> P1 -> P2 -> P3 is counter-clockwise by the shoelace rule: the outward normal is to the right of each edge
      const A = P[i], B = P[(i + 1) % 4], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L;
      const a = this.v(A[0], y0, A[1], nx, 0, nz, part, w, ...info), b2 = this.v(B[0], y0, B[1], nx, 0, nz, part, w, ...info), c2 = this.v(B[0], y1, B[1], nx, 0, nz, part, w, ...info), d = this.v(A[0], y1, A[1], nx, 0, nz, part, w, ...info); this.tri(a, c2, b2); this.tri(a, d, c2);
    }
    const q = []; for (const a of P) q.push(a[0], a[1]); this.cap(q, y1, info, part, w);
  }
  /** A vertical-ish tapered cylinder (n sides), base radius r0 at y0, top radius r1 at y1: poles, trunks, tanks. */
  cyl(cx, cz, r0, r1, y0, y1, n, info, w0 = 0, w1 = 0, fu = 0) {
    const base = this.nv, sl = (r0 - r1) / Math.max(y1 - y0, 1e-6), nn = 1 / Math.hypot(1, sl);
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.v(cx + c * r0, y0, cz + s * r0, c * nn, sl * nn, s * nn, fu, w0, ...info); this.v(cx + c * r1, y1, cz + s * r1, c * nn, sl * nn, s * nn, fu, w1, ...info); }
    for (let i = 0; i < n; i++) { const a = base + i * 2; this.tri(a, a + 3, a + 2); this.tri(a, a + 1, a + 3); }
  }
  /** A low-poly ball (an icosphere-ish lat/long blob): crowns of trees. */
  blob(cx, cy, cz, rx, ry, rz, seg, info, fu = 0, w0 = 0.5, w1 = 1) {
    const base = this.nv, rows = seg, cols = seg * 2;
    for (let r = 0; r <= rows; r++) { const th = (r / rows) * Math.PI, y = Math.cos(th), rr = Math.sin(th); for (let c = 0; c < cols; c++) { const ph = (c / cols) * Math.PI * 2, x = Math.cos(ph) * rr, z = Math.sin(ph) * rr; this.v(cx + x * rx, cy + y * ry, cz + z * rz, x, y, z, fu, w0 + (w1 - w0) * (1 - r / rows), ...info); } }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = base + r * cols + c, b = base + r * cols + ((c + 1) % cols), d = base + (r + 1) * cols + c, e = base + (r + 1) * cols + ((c + 1) % cols); this.tri(a, b, d); this.tri(b, e, d); }
  }
  /** Finish: trimmed typed arrays (indices as Uint16 when they fit). Positions are shifted by (-ox, -oz): a chunk's vertices are relative to its own corner, so they stay precise far from the origin. */
  finish(ox = 0, oz = 0) {
    const nv = this.nv, ni = this.ni, idx = nv < 65536 ? Uint16Array.from(this.idx.subarray(0, ni)) : this.idx.slice(0, ni), pos = this.pos.slice(0, nv * 3), b = nv ? this.b.slice() : [0, 0, 0, 0, 0, 0];
    if (ox || oz) { for (let k = 0; k < nv; k++) { pos[k * 3] -= ox; pos[k * 3 + 2] -= oz; } b[0] -= ox; b[3] -= ox; b[2] -= oz; b[5] -= oz; }
    return { nv, ni, pos, cn: this.cn.slice(0, nv * 4), fuv: this.fuv.slice(0, nv * 2), info: this.info.slice(0, nv * 4), idx, bounds: b };
  }
}
export const bytesOf = (m) => m ? m.pos.byteLength + m.cn.byteLength + m.fuv.byteLength + m.info.byteLength + m.idx.byteLength : 0;
