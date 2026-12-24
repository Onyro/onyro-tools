// Roads as geometry and street furniture as drivers: ribbons (the road surface the markings, lamp pools and traffic lights are drawn on), lamps, trees, parked cars.
// Everything is placed by a coordinate along a road (arc length s, side), so it is a pure function of the road and the seed; a chunk builds the pieces whose position falls inside its rectangle.
import { hash, hash01, r2, hashFloats } from './rng.js';
import { treeSeed } from './styles/vegetation.js';      // which species stands where: a vegetation mix per style (data), applied by choosing the 8-bit seed
import { pointIn, bbox } from './geom.js';

const Y_ROAD = 0.03;   // ribbons sit 3 cm above the ground plane (and use a depth bias) so the markings never fight the asphalt under them

/** Position and unit tangent at arc length s along a sampled polyline (pts flat, cumulative s). */
export function along(pts, S, s, out) {
  const n = S.length - 1; let lo = 0, hi = n; if (s <= 0) { lo = 0; } else if (s >= S[n]) lo = n - 1; else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } }
  const a = lo, b = lo + 1, seg = S[b] - S[a] || 1, t = Math.min(Math.max((s - S[a]) / seg, 0), 1), dx = pts[2 * b] - pts[2 * a], dz = pts[2 * b + 1] - pts[2 * a + 1], L = Math.hypot(dx, dz) || 1;
  out[0] = pts[2 * a] + dx * t; out[1] = pts[2 * a + 1] + dz * t; out[2] = dx / L; out[3] = dz / L; return out;
}

/** The road surface of a polyline road as ribbon pieces (one per ~12 m segment) owned by the chunk holding their midpoint. cls 0..2 arterial classes, 3 street. */
export function ribbon(mb, pts, S, hw, cls, roadId, s0, s1, own, spacing) {
  const F = typeof spacing === 'object' ? spacing : { lampEvery: spacing }; spacing = F.lampEvery; const tactile = cls <= 2 && (F.tactile ?? false);       // tactile paving strips along the kerb of arterial roads when a style asks for them
  const n = S.length - 1, nx = new Float64Array(n + 1), nz = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {   // mitred normals at the vertices
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, n), dx = pts[2 * b] - pts[2 * a], dz = pts[2 * b + 1] - pts[2 * a + 1], L = Math.hypot(dx, dz) || 1; nx[i] = dz / L; nz[i] = -dx / L;
  }
  const hwc = Math.round(hw * 10), sc = Math.round(spacing), tmp = [0, 0, 0, 0], tmp2 = [0, 0, 0, 0], ph = hash(roadId, 0x7a) & 255;
  for (let i = 0; i < n; i++) {
    const a0 = Math.max(S[i], s0), a1 = Math.min(S[i + 1], s1); if (a1 - a0 < 0.05) continue;
    const mx = (pts[2 * i] + pts[2 * i + 2]) / 2, mz = (pts[2 * i + 1] + pts[2 * i + 3]) / 2; if (!own(mx, mz)) continue;
    // positions at the clipped ends
    const f0 = (a0 - S[i]) / (S[i + 1] - S[i] || 1), f1 = (a1 - S[i]) / (S[i + 1] - S[i] || 1), L = (k) => (u, v) => u + (v - u) * k;
    const x0 = L(f0)(pts[2 * i], pts[2 * i + 2]), z0 = L(f0)(pts[2 * i + 1], pts[2 * i + 3]), x1 = L(f1)(pts[2 * i], pts[2 * i + 2]), z1 = L(f1)(pts[2 * i + 1], pts[2 * i + 3]);
    const n0x = L(f0)(nx[i], nx[i + 1]), n0z = L(f0)(nz[i], nz[i + 1]), n1x = L(f1)(nx[i], nx[i + 1]), n1z = L(f1)(nz[i], nz[i + 1]);
    const atStart = a0 <= s0 + 0.001, atEnd = a1 >= s1 - 0.001, flags = (atStart ? 4 : 0) + (atEnd && !atStart ? 8 : 0), anchor = Math.round((atStart ? s0 : s1) * 10) & 255;      // the first and the last piece of a road carry the zebra crossing: flag bits in the class byte, the end's position (dm mod 25.6 m) where the lamp spacing used to be
    mb.begin(); const v = (x, z, kx, kz, s, side) => mb.v(x + kx * hw * side, Y_ROAD, z + kz * hw * side, 0, 1, 0, s, side * hw, cls + flags, hwc, flags ? anchor : 0, ph);
    const A = v(x0, z0, n0x, n0z, a0, -1), B = v(x0, z0, n0x, n0z, a0, 1), C = v(x1, z1, n1x, n1z, a1, 1), D = v(x1, z1, n1x, n1z, a1, -1);
    mb.tri(A, C, B); mb.tri(A, D, C);
    if (tactile) for (const side of [-1, 1]) { const t = (x, z, kx, kz, s, off) => mb.v(x + kx * off * side, 0.168, z + kz * off * side, 0, 1, 0, s, side * off, cls + 16, hwc, 0, ph); const a = t(x0, z0, n0x, n0z, a0, hw + 0.4), b = t(x0, z0, n0x, n0z, a0, hw + 1.0), c = t(x1, z1, n1x, n1z, a1, hw + 1.0), d = t(x1, z1, n1x, n1z, a1, hw + 0.4); mb.tri(a, c, b); mb.tri(a, d, c); }
    mb.end(hash(roadId, i, 0xab));
  }
  void tmp; void tmp2;
}

// the instance lists a chunk carries: lamps [headX, headZ, yaw, seed], trees [x, z, size, seed], cars, grass [x, z, seed] (3 floats), signals [x, z, yaw it faces, seed], bollards [x, z, 0, seed], bins [x, z, yaw, seed], poles [x, z, yaw toward the road, seed] (trolley-bus poles), wires [x0, z0, x1, z1] (one wire between two poles), gantries [x, z, yaw along the road, half width], acs [x, y, z, yaw]
export const INST_KINDS = ['lamps', 'trees', 'cars', 'grass', 'signals', 'bollards', 'bins', 'poles', 'wires', 'gantries', 'acs', 'bags', 'cables', 'pendants'];       // bags [x, z, yaw, seed] rubbish bags, cables [x0, z0, x1, z1] loose cables across a street, pendants [x, z, yaw, seed] a lamp hung on a cable across the street
export const newInst = (mix) => { const o = {}; for (const k of INST_KINDS) o[k] = []; if (mix !== undefined) o.mix = mix; return o; };
export const packInst = (I) => { const o = {}; for (const k of INST_KINDS) o[k] = new Float32Array(I[k]); return o; };
export const hasInst = (I) => INST_KINDS.some((k) => I[k].length);
/** A unit hung on a facade (air conditioner): (x, y, z) its centre, yaw the direction it faces (outward). Balcony and facade code of any style calls this; foliage.js draws it. */
export function instAC(inst, x, y, z, yaw) { inst.acs.push(x, y, z, yaw); }
// furniture that a style switches on or off (P.furniture.signals ...): traffic lights, bollards and bins are on by default, trolley wires and sign gantries off, tactile strips off
const FD = { signals: true, bollards: true, bins: true, wires: false, gantries: false, tactile: false, litter: false, cables: false };
const on = (F, k) => F[k] ?? FD[k];
const LAMP = [0, 0, 0, 0];
/** Add a tree to an instance list (the record the page draws as a recipe tree: foliage.js picks species and variant from `seed`, 0..255). Any source of trees, generated or OSM, goes through here. */
export function instTree(inst, x, z, size, seed) { inst.trees.push(x, z, size, seed & 255); }
/** Add a street lamp: (x, z) is the foot of the pole, yaw the direction its arm points (toward the road). The record holds the HEAD position, 1.55 m out along the arm. */
export function instLamp(inst, x, z, yaw, seed) { inst.lamps.push(x + Math.cos(yaw) * 1.55, z + Math.sin(yaw) * 1.55, yaw, seed & 255); }
function lamp(mb, x, z, yaw, seed, id, inst) {
  // with an instance list the lamp is not geometry: the page draws one swept lamp mesh at every record (foliage.js); the seam hash still covers the record
  if (inst) { instLamp(inst, x, z, yaw, seed); if (mb.prims) mb.prims.push([id, hashFloats([x, z, yaw, seed])]); return; }
  mb.begin();
  // pole, arm toward the road, head; part ids in fuv.x: 0 pole, 1 head
  mb.cyl(x, z, 0.09, 0.06, 0, 7.2, 6, [0, seed, 0, 0], 0, 0, 0);
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  mb.box(x + dx * 0.8, z + dz * 0.8, 1.7, 0.1, yaw, 7.0, 7.14, [0, seed, 0, 0], 0, 0);
  mb.box(x + dx * 1.55, z + dz * 1.55, 0.7, 0.34, yaw, 6.88, 7.04, [0, seed, 0, 0], 1, 1);
  mb.end(id);
}
function tree(mb, x, z, size, seed, id, inst) {
  if (inst) { instTree(inst, x, z, size, seed); if (mb.prims) mb.prims.push([id, hashFloats([x, z, size, seed])]); return; }      // instanced: the species and the variant come from the seed (foliage.js)
  mb.begin();
  mb.cyl(x, z, 0.2 * size, 0.1 * size, 0, 3.6 * size, 6, [0, seed, 0, 0], 0, 0, 2);
  mb.blob(x, 5.0 * size, z, 2.3 * size, 2.7 * size, 2.3 * size, 4, [0, seed, 0, 0], 3, 0.1, 1);
  mb.end(id);
}
const CAR_COLOURS = 8;
function car(mb, x, z, yaw, seed, id, inst) {
  mb.begin(); if (inst) inst.cars.push(x, z, yaw, seed);
  const L = 4.1 + r2(seed, 1) * 0.6, W = 1.8, c = Math.cos(yaw), s = Math.sin(yaw), info = [seed % CAR_COLOURS, seed, 0, 0], pt = (u, v, y) => [x + c * u - s * v, y, z + s * u + c * v];
  for (const u of [-L * 0.31, L * 0.31]) for (const v of [-(W / 2 - 0.12), W / 2 - 0.12]) mb.box(x + c * u - s * v, z + s * u + c * v, 0.66, 0.26, yaw, 0, 0.62, info, 0);       // wheels (dark)
  mb.box(x, z, L, W - 0.1, yaw, 0.3, 0.86, info, 4);                                                                                                                                // body
  // cabin: a truncated pyramid, set back; glass on the sides, body colour on the roof
  const cl = L * 0.52, cu = -L * 0.06, y0 = 0.86, y1 = 1.4, wl = W * 0.46, wt = W * 0.37, tl = cl * 0.32;
  const b0 = pt(cu - cl / 2, -wl, y0), b1 = pt(cu + cl / 2, -wl, y0), b2 = pt(cu + cl / 2, wl, y0), b3 = pt(cu - cl / 2, wl, y0), t0 = pt(cu - cl / 2 + tl * 1.2, -wt, y1), t1 = pt(cu + cl / 2 - tl * 0.7, -wt, y1), t2 = pt(cu + cl / 2 - tl * 0.7, wt, y1), t3 = pt(cu - cl / 2 + tl * 1.2, wt, y1);
  mb.flatQuad(b0, b1, t1, t0, info, 5, 0); mb.flatQuad(b1, b2, t2, t1, info, 5, 0); mb.flatQuad(b2, b3, t3, t2, info, 5, 0); mb.flatQuad(b3, b0, t0, t3, info, 5, 0); mb.flatQuad(t0, t1, t2, t3, info, 4, 0);
  mb.end(id);
}

/** Furniture along a road: lamps (both sides, facing the road), trees between them, parked cars at the kerb. */
export function furnitureAlong(mb, F, pts, S, hw, roadId, s0, s1, own, cls, inst) {
  extras(mb, F, pts, S, hw, roadId, s0, s1, own, cls, inst);
  const tmp = [0, 0, 0, 0], sp = F.lampEvery, inLamp = (s) => { const f = ((s % sp) + sp) % sp; return Math.abs(f - sp / 2) < 4; };
  for (let k = Math.ceil((s0 - sp / 2) / sp); ; k++) {
    const s = k * sp + sp / 2; if (s > s1 - 3) break; if (s < s0 + 3) continue;
    for (const side of [-1, 1]) {
      along(pts, S, s, tmp); const nxs = tmp[3], nzs = -tmp[2], x = tmp[0] + nxs * (hw + F.lampOff) * side, z = tmp[1] + nzs * (hw + F.lampOff) * side;
      if (own(x, z)) { const id = hash(roadId, k, side, 0x1a); lamp(mb, x, z, Math.atan2(-nzs * side, -nxs * side), id & 255, id, inst); }
    }
  }
  if (cls <= 2 || cls === 3) {
    for (let k = Math.ceil((s0 - 4) / F.treeEvery); ; k++) {
      const s = k * F.treeEvery + F.treeEvery * 0.25; if (s > s1 - 4) break; if (s < s0 + 4 || inLamp(s)) continue;
      const side = (k & 1) ? 1 : -1; if (hash01(roadId, k, 0x71) > 0.72) continue;
      along(pts, S, s, tmp); const x = tmp[0] + tmp[3] * (hw + F.treeOff) * side, z = tmp[1] - tmp[2] * (hw + F.treeOff) * side;
      if (own(x, z)) { const id = hash(roadId, k, 0x73), sd = treeSeed(F.trees, id); if (sd >= 0) tree(mb, x, z, 0.8 + hash01(roadId, k, 0x72) * 0.55, sd, id, inst); }
    }
    for (let k = Math.ceil((s0 + 12) / 6.4); ; k++) {
      const s = k * 6.4; if (s > s1 - 12) break; for (const side of [-1, 1]) {
        if (hash01(roadId, k, side, 0x81) > F.carChance * 0.6 || inLamp(s)) continue;
        along(pts, S, s, tmp); const x = tmp[0] + tmp[3] * (hw - F.carLane + 0.6) * side, z = tmp[1] - tmp[2] * (hw - F.carLane + 0.6) * side;
        if (own(x, z)) { const id = hash(roadId, k, side, 0x83); car(mb, x, z, Math.atan2(tmp[3], tmp[2]) + (hash01(roadId, k, side, 0x82) < 0.04 ? 0.04 : 0), id & 255, id, inst); }
      }
    }
  }
}
/** Signals and bollards at the junction ends of an arterial road, bins along its pavements, trolley-bus poles and wires, direction gantries (each a switch of P.furniture; instances only). */
export function extras(mb, F, pts, S, hw, roadId, s0, s1, own, cls, inst) {
  if (!inst) return; const tmp = [0, 0, 0, 0], T = [0, 0, 0, 0], rec = (kind, id, x, z, a, b) => { inst[kind].push(x, z, a, b); if (mb.prims) mb.prims.push([id, hashFloats([x, z, a, b, kind.length])]); };
  const at = (s, off, side) => { along(pts, S, s, tmp); return [tmp[0] + tmp[3] * off * side, tmp[1] - tmp[2] * off * side]; };
  if (cls <= 2 && (on(F, 'signals') || on(F, 'bollards'))) for (const end of [0, 1]) {
    const s = end ? s1 + 0.4 : s0 - 0.4, side = end ? -1 : 1; along(pts, S, s, T); const dirx = end ? -T[2] : T[2], dirz = end ? -T[3] : T[3], yaw = Math.atan2(dirz, dirx);
    if (on(F, 'signals')) { const [x, z] = at(s, hw + 0.9, side); if (own(x, z)) { const id = hash(roadId, end, 0x5a1); rec('signals', id, x, z, yaw, id & 255); } }
    if (on(F, 'bollards')) for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const [x, z] = at(s + (end ? -1 : 1) * (1.0 + i * 1.5), hw + 0.4, sd); if (own(x, z)) { const id = hash(roadId, end, sd, i, 0xb011); rec('bollards', id, x, z, 0, id & 255); } }
  }
  if (on(F, 'bins')) for (let k = Math.ceil((s0 + 6) / 21); ; k++) {
    const s = k * 21 + hash01(roadId, k, 0xb1) * 8; if (s > s1 - 6) break; if (hash01(roadId, k, 0xb2) > 0.2) continue; const side = hash01(roadId, k, 0xb3) < 0.5 ? -1 : 1, n = 1 + Math.floor(hash01(roadId, k, 0xb4) * 3);
    for (let i = 0; i < n; i++) { const [x, z] = at(s + i * 0.75, hw + 2.7 + (i % 2) * 0.1, side); if (own(x, z)) { const id = hash(roadId, k, i, 0xb5), yawB = Math.atan2(side * tmp[2], -side * tmp[3]); rec('bins', id, x, z, yawB, id & 255);
        if (on(F, 'litter') && hash01(roadId, k, i, 0xb6) < 0.7) for (let q = 0, nb = 1 + Math.floor(hash01(roadId, k, i, 0xb7) * 3); q < nb; q++) { const a = (hash01(roadId, k, i, q, 0xb8) - 0.5) * 2.4, d = 0.45 + hash01(roadId, k, i, q, 0xb9) * 0.5; rec('bags', hash(id, q, 0xba), x + Math.cos(yawB + 1.5708) * a + Math.cos(yawB) * d, z + Math.sin(yawB + 1.5708) * a + Math.sin(yawB) * d, yawB + a, hash(id, q, 0xbb) & 255); } } }
  }
  if (cls <= 1 && on(F, 'wires')) {
    const sw = 36, h = hw * 0.5; let prev = null;
    for (let k = Math.ceil((s0 + 4) / sw); ; k++) {
      const s = k * sw + 9; if (s > s1 - 4) break; const side = (k & 1) ? 1 : -1, [x, z] = at(s, hw + 0.9, side);
      if (own(x, z)) { const id = hash(roadId, k, 0xe01); rec('poles', id, x, z, Math.atan2(side * tmp[2], -side * tmp[3]), id & 255); }
      const here = [s]; if (prev !== null) for (const lat of [-h - 0.55, -h + 0.55, h - 0.55, h + 0.55]) { const [x0, z0] = at(prev, Math.abs(lat), Math.sign(lat) || 1), [x1, z1] = at(s, Math.abs(lat), Math.sign(lat) || 1); if (own((x0 + x1) / 2, (z0 + z1) / 2)) { const id = hash(roadId, k, Math.round(lat * 10), 0xe02); rec('wires', id, x0, z0, x1, z1); } }
      prev = here[0];
    }
  }
  if (cls >= 2 && on(F, 'cables')) for (let k = Math.ceil((s0 + 6) / 15); ; k++) {
    const s = k * 15 + hash01(roadId, k, 0xc1) * 6; if (s > s1 - 6) break; if (hash01(roadId, k, 0xc2) > 0.6) continue; const L = hw + 4.3, n = 1 + Math.floor(hash01(roadId, k, 0xc3) * 3);
    for (let i = 0; i < n; i++) { const [xa, za] = at(s + i * 0.3, L, 1), [xb, zb] = at(s + i * 0.3 + (hash01(roadId, k, i, 0xc4) - 0.5) * 1.5, L, -1); if (own((xa + xb) / 2, (za + zb) / 2)) rec('cables', hash(roadId, k, i, 0xc5), xa, za, xb, zb); }
    if (hash01(roadId, k, 0xc6) < 0.45) { const [x, z] = at(s, 0, 1); if (own(x, z)) { const id = hash(roadId, k, 0xc7); rec('pendants', id, x, z, Math.atan2(tmp[3], tmp[2]), id & 255); } }
  }
  if (cls === 0 && on(F, 'gantries')) for (let k = Math.ceil((s0 + 60) / 260); ; k++) {
    const s = k * 260 + 100; if (s > s1 - 60) break; if (hash01(roadId, k, 0x9a) > 0.6) continue; const [x, z] = at(s, 0, 1); if (own(x, z)) { const id = hash(roadId, k, 0x9a7); rec('gantries', id, x, z, Math.atan2(tmp[3], tmp[2]), hw + 0.8); }
  }
}
export function parkTrees(mb, poly, id, own, inst, hedge = false) {
  const [x0, z0, x1, z1] = bbox(poly.p), step = 10;
  for (let x = Math.floor(x0 / step) * step; x < x1; x += step) for (let z = Math.floor(z0 / step) * step; z < z1; z += step) {
    const jx = x + r2(id, x, z, 1) * step, jz = z + r2(id, x, z, 2) * step; if (r2(id, x, z, 3) > 0.55 || !pointIn(poly.p, jx, jz) || !own(jx, jz)) continue;
    { const tid = hash(id, x, z), sd = treeSeed(inst?.mix, tid); if (sd >= 0) tree(mb, jx, jz, 0.9 + r2(id, x, z, 4) * 0.7, sd, tid, inst); }
  }
  // grass: a tuft every ~3 m on a jittered grid (the page draws them near the camera only), recorded as one hash per park piece
  if (inst) { const gs = 3, g0 = inst.grass.length; for (let x = Math.floor(x0 / gs) * gs; x < x1; x += gs) for (let z = Math.floor(z0 / gs) * gs; z < z1; z += gs) { const jx = x + r2(id, x, z, 11) * gs, jz = z + r2(id, x, z, 12) * gs; if (!pointIn(poly.p, jx, jz) || !own(jx, jz)) continue; inst.grass.push(jx, jz, Math.floor(r2(id, x, z, 13) * 255)); }
    if (mb.prims && inst.grass.length > g0) mb.prims.push([hash(id, 0x6a55), hashFloats(inst.grass.slice(g0))]); }
  // hedges: low boxes along the park's edge, inset a metre, with gaps where people walk in (a block that is a park, not a courtyard)
  if (hedge) { const p = poly.p, n = p.length >> 1; let A2 = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A2 += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; } const sg = A2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1], L = Math.hypot(bx - ax, bz - az); if (L < 6) continue; const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * sg, nz = dx * sg, yaw = Math.atan2(dz, dx), segs = Math.floor(L / 2.4);
      for (let k = 0; k < segs; k++) { const t = (k + 0.5) / segs * L; if (t < 2.5 || t > L - 2.5) continue; if (r2(id, i, k, 21) < 0.22) continue; const cx = ax + dx * t + nx * 1.1, cz = az + dz * t + nz * 1.1; if (!own(cx, cz) || !pointIn(p, cx, cz)) continue;
        const hid = hash(id, i, k, 0x4e), hgt = 0.85 + r2(id, i, k, 22) * 0.35; mb.begin(); mb.box(cx, cz, L / segs + 0.05, 0.85, yaw, 0, hgt, [0, hid & 255, 0, 0], 6, 0); mb.end(hid); } } }
}
void LAMP;
