// Architectural parts for the building grammar: roofs (gable, hip, mansard, shed, stepped gable), boxes along walls, balconies, bay windows, chimneys, dormers, porches, steps, fences, tanks, trees, wires.
// Pure functions of their arguments over a MeshBuilder (no randomness except what the caller passes in, no three.js), so a Worker, Node and the page build identical bits.
// The facade shader reads three things from every vertex: info = (kind * 32 + style, seed, bay width code, floor height code) and fuv. What these parts use:
//   kind WALL (0)   a facade: fuv = (bays along, floors up); the shader draws windows at bay centres (palette 2 = glass, 7 = white modern: big windows; others: punched windows)
//   kind ROOF (1)   style 0 gravel, 1 tiles (terracotta or slate by the building seed), 8 pavement, 9 lawn / foliage
//   kind PLAIN (2)  a flat colour of the wall palette in `style` (chimneys, balcony slabs, fences, trunks, tank walls)
//   kind AWNING (3) with fuv.x = 0: a flat accent colour; style is a COL id (red, blue, green, yellow, purple, white, orange, dark): doors, shutters, signs, painted walls
import { KIND, bayCode, floorCode } from './mesh.js';
import { earClip } from './geom.js';

export const COL = { red: 0, blue: 1, green: 2, yellow: 3, purple: 4, white: 5, orange: 6, dark: 7 };
export const ROOFMAT = { gravel: 0, tile: 1, paved: 8, lawn: 9 };
/** The vertex info of a roof material by name. 'tile' is the shader's roof tiles (terracotta or slate by a hash of the building seed, which a generator cannot steer); the others are flat colours of the existing palettes,
 *  so a style can ask for terracotta, slate, timber, straw, sand, white or concrete roofs today (a shader that knows roof styles 2..7 can paint them properly later). */
export function roofInfo(name, seed = 0) {
  switch (name) {
    case 'terracotta': return inf(KIND.roof, 3, seed); case 'coppi': return inf(KIND.roof, 16, seed); case 'slate': return inf(KIND.awning, COL.dark, seed); case 'timber': return inf(KIND.plain, 5, seed); case 'straw': return inf(KIND.plain, 3, seed);
    case 'sand': return inf(KIND.plain, 6, seed); case 'white': return inf(KIND.plain, 7, seed); case 'concrete': return inf(KIND.plain, 1, seed); case 'gravel': return inf(KIND.roof, 0, seed);
    case 'paved': return inf(KIND.roof, 8, seed); case 'lawn': case 'green': return inf(KIND.roof, 9, seed); default: return inf(KIND.roof, 1, seed);
  }
}
/** info for a vertex: kind, style, building seed byte, bay code, floor code. */
export const inf = (kind, style, seed = 0, bc = 0, fc = 0) => [kind * 32 + style, seed, bc, fc];
export const plain = (palette, seed = 0) => inf(KIND.plain, palette, seed);
export const accent = (col, seed = 0) => inf(KIND.awning, col, seed);
export const roofI = (mat, seed = 0) => inf(KIND.roof, mat, seed);

// ---------------------------------------------------------------- quads and triangles with a known normal
/** A quad from four points (any order that goes round it). `n` is [nx,ny,nz], 'up' or 'down': the winding is fixed so the front face looks that way. uv: four [u, w] pairs for fuv. */
export function quad(mb, P, n, info, uv) {
  const a = P[0], b = P[1], c = P[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); if (L < 1e-9) return; nx /= L; ny /= L; nz /= L;
  let flip;
  if (n === 'up') flip = ny < 0; else if (n === 'down') flip = ny > 0; else flip = nx * n[0] + ny * n[1] + nz * n[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const i0 = [], t = uv ?? [[0, 0], [0, 0], [0, 0], [0, 0]];
  for (let k = 0; k < 4; k++) { const q = P[k]; i0.push(mb.v(q[0], q[1], q[2], nx, ny, nz, t[k][0], t[k][1], info[0], info[1], info[2], info[3])); }
  if (flip) mb.quad(i0[0], i0[3], i0[2], i0[1]); else mb.quad(i0[0], i0[1], i0[2], i0[3]);
}
export function tri(mb, A, B, C, n, info, uv) {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); if (L < 1e-9) return; nx /= L; ny /= L; nz /= L;
  const flip = n === 'up' ? ny < 0 : n === 'down' ? ny > 0 : nx * n[0] + ny * n[1] + nz * n[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const t = uv ?? [[0, 0], [0, 0], [0, 0]], a = mb.v(A[0], A[1], A[2], nx, ny, nz, t[0][0], t[0][1], ...info), b = mb.v(B[0], B[1], B[2], nx, ny, nz, t[1][0], t[1][1], ...info), c = mb.v(C[0], C[1], C[2], nx, ny, nz, t[2][0], t[2][1], ...info);
  if (flip) mb.tri(a, c, b); else mb.tri(a, b, c);
}
/** A wall panel from (ax,az) to (bx,bz), y0..y1, facade coordinates (bays along, floors f0..f1 up). The outward normal is to the right of A->B (counter-clockwise footprints). */
export function wallQ(mb, ax, az, bx, bz, y0, y1, info, bays = 1, f0 = 0, f1 = 1, uOff = 0) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, n = [dz / L, 0, -dx / L];
  quad(mb, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], n, info, [[uOff, f0], [uOff + bays, f0], [uOff + bays, f1], [uOff, f1]]);
}

/** A flat polygon (counter-clockwise footprint p) at height y facing DOWN: the underside of an overhang or of a building on stilts. */
export function capDown(mb, p, y, info) {
  const n = p.length >> 1, t = earClip(p), base = mb.nv;
  for (let i = 0; i < n; i++) mb.v(p[2 * i], y, p[2 * i + 1], 0, -1, 0, 0, 0, info[0], info[1], info[2], info[3]);
  for (let k = 0; k < t.length; k += 3) mb.tri(base + t[k], base + t[k + 1], base + t[k + 2]);
}

// ---------------------------------------------------------------- an oriented box (no bottom unless asked)
/** Centre (cx,cz), unit axis (ux,uz) with half length hu, the perpendicular axis (-uz,ux) with half length hv, from y0 up to y1. o.bottom: also a floor. o.top = false: no lid. */
export function obox(mb, cx, cz, ux, uz, hu, hv, y0, y1, info, o) {
  const vx = -uz, vz = ux, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + ux * a * hu + vx * b * hv, cz + uz * a * hu + vz * b * hv]), skip = o && o.skip;   // o.skip: side faces to leave out (0 = -v, 1 = +u, 2 = +v, 3 = -u), e.g. the one against a wall
  for (let i = 0; i < 4; i++) { if (skip && skip.includes(i)) continue; const A = C[i], B = C[(i + 1) % 4], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1; quad(mb, [[A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]]], [dz / L, 0, -dx / L], info); }
  if (!o || o.top !== false) quad(mb, C.map((c) => [c[0], y1, c[1]]), 'up', info);
  if (o && o.bottom) quad(mb, C.map((c) => [c[0], y0, c[1]]), 'down', info);
}
/** A box that follows a segment A->B (2D), pushed `off` metres along the unit normal (nx,nz), `w` thick (across) and y0..y1 tall. */
export function bar(mb, ax, az, bx, bz, nx, nz, off, w, y0, y1, info, o) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 0.05) return; obox(mb, (ax + bx) / 2 + nx * off, (az + bz) / 2 + nz * off, dx / L, dz / L, L / 2, w / 2, y0, y1, info, o);
}

// ---------------------------------------------------------------- roofs. A frame F is an oriented rectangle: u runs along the ridge.
export function frameOf(ob, ridgeLong = true) {
  const f = ridgeLong ? { cx: ob.cx, cz: ob.cz, ux: ob.ux, uz: ob.uz, vx: ob.vx, vz: ob.vz, hu: ob.hu, hv: ob.hv } : { cx: ob.cx, cz: ob.cz, ux: ob.vx, uz: ob.vz, vx: -ob.ux, vz: -ob.uz, hu: ob.hv, hv: ob.hu };
  f.P = (u, v, y) => [f.cx + f.ux * u + f.vx * v, y, f.cz + f.uz * u + f.vz * v]; return f;
}
/*
 * the slope on a roof quad: fuv = (the rise from eave to ridge in metres, 1 at the eave.. 2 at the ridge), so the coursed roofs (arch-surface.js roofFrame) and the
 * marble tiles (facade.js) count their courses from the eave. Only on the roof and material kinds: an accent quad's fuv means something else (a slate roof is a flat accent, a railing reads fuv.y)
 */
const slopeUV = (info, rise) => { const k = Math.floor(info[0] / 32); return k === KIND.roof || k === KIND.mat ? [[rise, 1], [rise, 1], [rise, 2], [rise, 2]] : undefined; };
export function gable(mb, F, y, rise, ov, infoR, infoG) {
  const U = F.hu + ov * 0.5, V = F.hv + ov, sl = rise / F.hv, ey = y - sl * ov, yr = y + rise, uvR = slopeUV(infoR, yr - ey);
  quad(mb, [F.P(-U, -V, ey), F.P(U, -V, ey), F.P(U, 0, yr), F.P(-U, 0, yr)], 'up', infoR, uvR);
  quad(mb, [F.P(-U, V, ey), F.P(U, V, ey), F.P(U, 0, yr), F.P(-U, 0, yr)], 'up', infoR, uvR);
  if (infoG) { tri(mb, F.P(F.hu, -F.hv, y), F.P(F.hu, F.hv, y), F.P(F.hu, 0, yr), [F.ux, 0, F.uz], infoG); tri(mb, F.P(-F.hu, -F.hv, y), F.P(-F.hu, F.hv, y), F.P(-F.hu, 0, yr), [-F.ux, 0, -F.uz], infoG); }
}
/** the slope's own uv for a roof triangle (as slopeUV: the rise, 1 at the eave, 2 at the ridge) */
const slopeTri = (info, rise) => { const k = Math.floor(info[0] / 32); return k === KIND.roof || k === KIND.mat ? [[rise, 1], [rise, 1], [rise, 2]] : undefined; };
/* a run of hip or ridge caps from A to B: a small prism lying on the slope, 30 cm wide and 9 cm high */
function capRun(mb, A, B, info) {
  const t = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(t[0], t[1], t[2]); if (L < 0.2) return; t[0] /= L; t[1] /= L; t[2] /= L;
  let s = [t[2], 0, -t[0]]; const sl = Math.hypot(s[0], s[2]); if (sl < 1e-4) return; s = [s[0] / sl, 0, s[2] / sl];
  let n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]; if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  const w = 0.15, h = 0.09, C = [[-1, 0], [1, 0], [1, 1], [-1, 1]], at = (P, a, b) => [P[0] + s[0] * a * w + n[0] * b * h, P[1] + n[1] * b * h, P[2] + s[2] * a * w + n[2] * b * h], a = C.map(([p, q]) => at(A, p, q)), b = C.map(([p, q]) => at(B, p, q));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, cn = [(C[i][0] + C[j][0]) / 2, (C[i][1] + C[j][1]) / 2 - 0.5]; quad(mb, [a[i], a[j], b[j], b[i]], [s[0] * cn[0] + n[0] * cn[1], s[1] * cn[0] + n[1] * cn[1], s[2] * cn[0] + n[2] * cn[1]], info); }
  quad(mb, a, [-t[0], -t[1], -t[2]], info); quad(mb, b, t, info);
}
/* a hip roof; it writes its slope in fuv like the gable so the coursed roofs count from the eave, and a coppi roof (style 16) gets caps down its hips and along its ridge in the roof tile */
export function hip(mb, F, y, rise, ov, infoR) {
  const U = F.hu + ov, V = F.hv + ov, sl = rise / F.hv, ey = y - sl * ov, yr = y + rise, r = Math.max(F.hu - F.hv, 0), uvQ = slopeUV(infoR, yr - ey), uvT = slopeTri(infoR, yr - ey);
  if (r < 0.4) { const a = F.P(0, 0, yr); for (let k = 0; k < 4; k++) { const [s, t] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k], [s2, t2] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][(k + 1) % 4]; tri(mb, F.P(s * U, t * V, ey), F.P(s2 * U, t2 * V, ey), a, 'up', infoR, uvT); } return; }
  quad(mb, [F.P(-U, -V, ey), F.P(U, -V, ey), F.P(r, 0, yr), F.P(-r, 0, yr)], 'up', infoR, uvQ);
  quad(mb, [F.P(-U, V, ey), F.P(U, V, ey), F.P(r, 0, yr), F.P(-r, 0, yr)], 'up', infoR, uvQ);
  tri(mb, F.P(U, -V, ey), F.P(U, V, ey), F.P(r, 0, yr), 'up', infoR, uvT); tri(mb, F.P(-U, -V, ey), F.P(-U, V, ey), F.P(-r, 0, yr), 'up', infoR, uvT);
  if (infoR[0] === KIND.roof * 32 + 16 && rise > 0.3) { const cap = [KIND.roof * 32 + 3, infoR[1], infoR[2], infoR[3]]; capRun(mb, F.P(-r, 0, yr + 0.03), F.P(r, 0, yr + 0.03), cap); for (const [su, sv, e] of [[-1, -1, -r], [1, -1, r], [1, 1, r], [-1, 1, -r]]) capRun(mb, F.P(su * U, sv * V, ey), F.P(e, 0, yr), cap); }
}
/** A mansard: a steep band (h1 high, `run` in) all round, then a low hip. Returns the frame of the upper rectangle and its base height. */
export function mansard(mb, F, y, h1, run, ov, topRise, infoR, infoTop) {
  const U = F.hu + ov, V = F.hv + ov, u2 = F.hu - run, v2 = F.hv - run; if (u2 < 1.0 || v2 < 0.8) { hip(mb, F, y, Math.min(F.hv * 0.7, 3.5), ov, infoR); return { F, y }; }
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], E = C.map(([a, b]) => F.P(a * U, b * V, y - 0.15)), T = C.map(([a, b]) => F.P(a * u2, b * v2, y + h1));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(mb, [E[i], E[j], T[j], T[i]], 'up', infoR); }
  const F2 = { ...F, hu: u2, hv: v2 }; if (topRise > 0.05) hip(mb, F2, y + h1, topRise, 0, infoTop ?? infoR); else quad(mb, T, 'up', infoTop ?? infoR);
  return { F: F2, y: y + h1 };
}
/** A single slope falling toward -v (the low edge), with the wall closing the high edge and the two sides. */
export function shed(mb, F, y, rise, ov, infoR, infoW) {
  const U = F.hu + ov * 0.5, V = F.hv + ov, sl = rise / (2 * F.hv), ey = y - sl * ov;
  quad(mb, [F.P(-U, -V, ey), F.P(U, -V, ey), F.P(U, F.hv, y + rise), F.P(-U, F.hv, y + rise)], 'up', infoR);
  if (infoW) { quad(mb, [F.P(-F.hu, F.hv, y), F.P(F.hu, F.hv, y), F.P(F.hu, F.hv, y + rise), F.P(-F.hu, F.hv, y + rise)], [F.vx, 0, F.vz], infoW); tri(mb, F.P(F.hu, -F.hv, y), F.P(F.hu, F.hv, y), F.P(F.hu, F.hv, y + rise), [F.ux, 0, F.uz], infoW); tri(mb, F.P(-F.hu, -F.hv, y), F.P(-F.hu, F.hv, y), F.P(-F.hu, F.hv, y + rise), [-F.ux, 0, -F.uz], infoW); }
}
/** The roof surface height at (u, v) of a roof described by { type, F, y, rise, h1 } (for chimneys, dormers and rooftop things). */
export function roofY(rf, u, v) {
  const { F, y, rise } = rf; if (rise <= 0) return y;
  switch (rf.type) {
    case 'gable': case 'stepped': return y + rise * Math.max(0, 1 - Math.abs(v) / F.hv);
    case 'hip': return y + rise * Math.max(0, Math.min(1 - Math.abs(v) / F.hv, (F.hu - Math.abs(u)) / F.hv));
    case 'shed': return y + rise * Math.min(1, Math.max(0, (v + F.hv) / (2 * F.hv)));
    case 'mansard': return y + (rf.h1 ?? rise);
    default: return y;
  }
}

// ---------------------------------------------------------------- wall-mounted parts. Each takes the wall as A->B (2D) with the outward unit normal (nx,nz).
/** A band that stands out from a wall along A->B: a front, a top and an underside (12 vertices), `out` metres proud, y0..y1 tall; ends = true closes the two ends (8 more). A cornice, a string course, a balcony slab, a parapet. */
export function band3(mb, ax, az, bx, bz, nx, nz, out, y0, y1, info, ends) {
  const px = nx * out, pz = nz * out;
  quad(mb, [[ax + px, y0, az + pz], [bx + px, y0, bz + pz], [bx + px, y1, bz + pz], [ax + px, y1, az + pz]], [nx, 0, nz], info);
  quad(mb, [[ax, y1, az], [bx, y1, bz], [bx + px, y1, bz + pz], [ax + px, y1, az + pz]], 'up', info);
  quad(mb, [[ax, y0, az], [bx, y0, bz], [bx + px, y0, bz + pz], [ax + px, y0, az + pz]], 'down', info);
  if (ends) { const L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L; quad(mb, [[ax, y0, az], [ax + px, y0, az + pz], [ax + px, y1, az + pz], [ax, y1, az]], [-ux, 0, -uz], info); quad(mb, [[bx, y0, bz], [bx + px, y0, bz + pz], [bx + px, y1, bz + pz], [bx, y1, bz]], [ux, 0, uz], info); }
}
/** A balcony slab with a railing along A->B (already trimmed), `depth` out from the wall, its top at height y. rail: 'iron' (a dark open band: 12 vertices), 'solid' (the wall colour, 16), 'glass' (as solid), 'none'. A slab is 20 vertices. */
export function balcony(mb, ax, az, bx, bz, nx, nz, y, depth, slabPal, railPal, rail = 'iron', railH = 1.0, seed = 0) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.4) return; const ux = (bx - ax) / L, uz = (bz - az) / L;
  if (rail === 'bars') {   // a slab 14 cm thick and a railing of thin vertical bars. The railing is one light quad flagged for the shader (awning kind, white, fuv.y = 1; fuv.x runs 1 per 6 cm): until the facade
    // shader draws bars there (thin, mid-grey, faded to their average with distance) it is a flat light-grey band, a top rail on it. Two end quads close the sides.
    if (depth > 0.3) band3(mb, ax, az, bx, bz, nx, nz, depth, y - 0.14, y, plain(slabPal, seed), true);
    const d = Math.max(depth - 0.05, 0.05), px = nx * d, pz = nz * d, ri = accent(COL.white, seed), rh = railH, nU = L / 0.06, e1 = Math.max(depth / 0.06, 1);
    quad(mb, [[ax + px, y, az + pz], [bx + px, y, bz + pz], [bx + px, y + rh, bz + pz], [ax + px, y + rh, az + pz]], [nx, 0, nz], ri, [[0, 1], [nU, 1], [nU, 1], [0, 1]]);
    void e1;     // (the railing's two ends and its top rail are left out: 12 vertices a balcony saved, and the sides are seen edge-on)
    return;
  }
  if (rail !== 'iron' && rail !== 'none' && depth > 0.3) {   // a solid balcony is one box open on the wall side: front, top rim, underside, two ends, floor (24 vertices)
    const si = plain(slabPal, seed), px = nx * depth, pz = nz * depth, y0 = y - 0.16, y1 = y + railH, t = 0.1;
    quad(mb, [[ax + px, y0, az + pz], [bx + px, y0, bz + pz], [bx + px, y1, bz + pz], [ax + px, y1, az + pz]], [nx, 0, nz], si);
    quad(mb, [[ax + px, y1, az + pz], [bx + px, y1, bz + pz], [bx + px - nx * t, y1, bz + pz - nz * t], [ax + px - nx * t, y1, az + pz - nz * t]], 'up', si);
    quad(mb, [[ax, y0, az], [bx, y0, bz], [bx + px, y0, bz + pz], [ax + px, y0, az + pz]], 'down', si);
    quad(mb, [[ax, y0, az], [ax + px, y0, az + pz], [ax + px, y1, az + pz], [ax, y1, az]], [-ux, 0, -uz], si); quad(mb, [[bx, y0, bz], [bx + px, y0, bz + pz], [bx + px, y1, bz + pz], [bx, y1, bz]], [ux, 0, uz], si);
    quad(mb, [[ax, y, az], [bx, y, bz], [bx + px - nx * t, y, bz + pz - nz * t], [ax + px - nx * t, y, az + pz - nz * t]], 'up', si); return;
  }
  if (depth > 0.3) band3(mb, ax, az, bx, bz, nx, nz, depth, y - 0.16, y, plain(slabPal, seed), true);
  if (rail === 'none') return;
  const ri = rail === 'iron' ? accent(COL.dark, seed) : plain(railPal, seed), rh = rail === 'iron' ? railH * 0.8 : railH, d = Math.max(depth - 0.04, 0.05), px = nx * d, pz = nz * d;
  quad(mb, [[ax + px, y, az + pz], [bx + px, y, bz + pz], [bx + px, y + rh, bz + pz], [ax + px, y + rh, az + pz]], [nx, 0, nz], ri);
  if (depth > 0.3) { quad(mb, [[ax, y, az], [ax + px, y, az + pz], [ax + px, y + rh, az + pz], [ax, y + rh, az]], [-ux, 0, -uz], ri); quad(mb, [[bx, y, bz], [bx + px, y, bz + pz], [bx + px, y + rh, bz + pz], [bx, y + rh, bz]], [ux, 0, uz], ri); }
  if (rail !== 'iron') quad(mb, [[ax + px, y + rh, az + pz], [bx + px, y + rh, bz + pz], [bx + px - nx * 0.1, y + rh, bz + pz - nz * 0.1], [ax + px - nx * 0.1, y + rh, az + pz - nz * 0.1]], 'up', ri);
}
/** A projecting bay window on a wall: a canted (three-sided) or square box of `w` m at the middle of the span A->B, `depth` out, floors y0..y1 (as many floors as fit), with a flat lid. Walls carry windows (palette `pal`). */
export function bayWindow(mb, ax, az, bx, bz, nx, nz, s, w, depth, y0, y1, fh, pal, lidPal, bayCodeV, floorCodeV, seed = 0, canted = true) {
  const L = Math.hypot(bx - ax, bz - az); if (L < w + 0.3) return; const ux = (bx - ax) / L, uz = (bz - az) / L, mx = ax + (bx - ax) * s, mz = az + (bz - az) * s, h = w / 2;
  const i1 = inf(KIND.wall, pal, seed, bayCodeV, floorCodeV), f0 = y0 / fh, f1 = y1 / fh, nF = Math.max(1, Math.round(f1 - f0));
  const p0 = [mx - ux * h, mz - uz * h], p3 = [mx + ux * h, mz + uz * h];
  if (canted) {
    const q = h * 0.55, p1 = [mx - ux * q + nx * depth, mz - uz * q + nz * depth], p2 = [mx + ux * q + nx * depth, mz + uz * q + nz * depth];
    wallQ(mb, p0[0], p0[1], p1[0], p1[1], y0, y1, i1, 1, f0, f0 + nF); wallQ(mb, p1[0], p1[1], p2[0], p2[1], y0, y1, i1, 1, f0, f0 + nF); wallQ(mb, p2[0], p2[1], p3[0], p3[1], y0, y1, i1, 1, f0, f0 + nF);
    quad(mb, [[p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [p2[0], y1, p2[1]], [p3[0], y1, p3[1]]], 'up', plain(lidPal, seed)); quad(mb, [[p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p2[0], y0, p2[1]], [p3[0], y0, p3[1]]], 'down', plain(lidPal, seed));
  } else {
    const p1 = [p0[0] + nx * depth, p0[1] + nz * depth], p2 = [p3[0] + nx * depth, p3[1] + nz * depth];
    wallQ(mb, p0[0], p0[1], p1[0], p1[1], y0, y1, plain(lidPal, seed)); wallQ(mb, p1[0], p1[1], p2[0], p2[1], y0, y1, i1, 1, f0, f0 + nF); wallQ(mb, p2[0], p2[1], p3[0], p3[1], y0, y1, plain(lidPal, seed));
    quad(mb, [[p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [p2[0], y1, p2[1]], [p3[0], y1, p3[1]]], 'up', plain(lidPal, seed));
  }
}
/** A rectangular accent patch flat on a wall (a door, a shutter, a sign, a painted panel): s = position along A->B (0..1) of its centre, width w, y0..y1, `lift` off the wall. */
export function patch(mb, ax, az, bx, bz, nx, nz, s, w, y0, y1, col, lift = 0.04, seed = 0) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.2) return; const ux = (bx - ax) / L, uz = (bz - az) / L, mx = ax + (bx - ax) * s + nx * lift, mz = az + (bz - az) * s + nz * lift, h = w / 2;
  quad(mb, [[mx - ux * h, y0, mz - uz * h], [mx + ux * h, y0, mz + uz * h], [mx + ux * h, y1, mz + uz * h], [mx - ux * h, y1, mz - uz * h]], [nx, 0, nz], accent(col, seed));
}
/** A flight of steps from the wall out: `n` boxes, `w` wide, centred at s along A->B, rising `rise` in total over `run` out. Steps climb away from the wall (the tallest touches it) when up = true. */
export function steps(mb, ax, az, bx, bz, nx, nz, s, w, n, rise, run, info, o) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.2) return; const ux = (bx - ax) / L, uz = (bz - az) / L, mx = ax + (bx - ax) * s, mz = az + (bz - az) * s, d = run / n;
  for (let k = 0; k < n; k++) obox(mb, mx + nx * (d * (k + 0.5)), mz + nz * (d * (k + 0.5)), ux, uz, w / 2, d / 2, (o && o.y0) || 0, (rise * (n - k)) / n + ((o && o.y0) || 0), info);
}
/** A flight of steps running ALONG a wall (an outside stair), from (x0, z0) along the unit direction (ux, uz) for `len`, rising `rise`, `w` wide on the outward side of the wall: a sloped tread and its outer cheek (7 vertices; at street scale a stair is a ramp with a wall). */
export function stairAlong(mb, x0, z0, ux, uz, nx, nz, len, rise, w, n, y0, info, rail) {
  const P = (s, t, y) => [x0 + ux * s + nx * t, y, z0 + uz * s + nz * t];
  quad(mb, [P(0, 0, y0), P(len, 0, y0 + rise), P(len, w, y0 + rise), P(0, w, y0)], 'up', info);
  tri(mb, P(0, w, 0), P(len, w, y0 + rise), P(len, w, 0), [nx, 0, nz], info);
  if (rail) tri(mb, P(0, 0, 0), P(len, 0, y0 + rise), P(len, 0, 0), [-nx, 0, -nz], info);
}
/** A chimney stack: a brick shaft (20 vertices), a flat cap (4) and `pots` small round pots (10 each). Its base is hidden in the roof. */
export function chimney(mb, x, z, ux, uz, w, d, ybase, ytop, brick, cap, pots = 0, potI = null) {
  obox(mb, x, z, ux, uz, w / 2, d / 2, ybase, ytop, brick); const vx = -uz, vz = ux, hw = w / 2 + 0.07, hd = d / 2 + 0.07; mb.addHeat?.(x, ytop, z, Math.max(w, d) * 0.5);
  quad(mb, [[x - ux * hw - vx * hd, ytop + 0.1, z - uz * hw - vz * hd], [x + ux * hw - vx * hd, ytop + 0.1, z + uz * hw - vz * hd], [x + ux * hw + vx * hd, ytop + 0.1, z + uz * hw + vz * hd], [x - ux * hw + vx * hd, ytop + 0.1, z - uz * hw + vz * hd]], 'up', cap);
  if (pots > 0) { const k = pots, pi = potI ?? cap; for (let i = 0; i < k; i++) { const t = k === 1 ? 0 : (i / (k - 1) - 0.5) * (w - 0.3); mb.cyl(x + ux * t, z + uz * t, 0.11, 0.09, ytop + 0.1, ytop + 0.55, 4, pi); } }
}
/** A Tuscan chimney (comignolo, read from Siena's roofs): a brick stack, a corbelled course, four short piers round a dark smoke hole and a little hipped cap of pantiles over them. */
export function capChimney(mb, x, z, ux, uz, w, d, ybase, ytop, brick, capRoof, dark) {
  const vx = -uz, vz = ux, ph = 0.3, pw = 0.1, y1 = ytop + 0.1, y2 = y1 + ph, hw = w / 2 + 0.06, hd = d / 2 + 0.06; mb.addHeat?.(x, ytop, z, Math.max(w, d) * 0.5);
  obox(mb, x, z, ux, uz, w / 2, d / 2, ybase, ytop, brick); obox(mb, x, z, ux, uz, hw, hd, ytop, y1, brick);
  obox(mb, x, z, ux, uz, hw - pw - 0.01, hd - pw - 0.01, y1, y2, dark, { top: false });
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) obox(mb, x + ux * a * (hw - pw / 2) + vx * b * (hd - pw / 2), z + uz * a * (hw - pw / 2) + vz * b * (hd - pw / 2), ux, uz, pw / 2, pw / 2, y1, y2, brick);
  obox(mb, x, z, ux, uz, hw + 0.04, hd + 0.04, y2, y2 + 0.06, brick, { bottom: true });
  const F = { cx: x, cz: z, ux, uz, vx, vz, hu: Math.max(hw, hd) + 0.04, hv: Math.min(hw, hd) + 0.04 }; if (hd > hw) { F.ux = vx; F.uz = vz; F.vx = -ux; F.vz = -uz; }
  F.P = (u, v, y) => [F.cx + F.ux * u + F.vx * v, y, F.cz + F.uz * u + F.vz * v]; hip(mb, F, y2 + 0.06, 0.2, 0.07, capRoof);
}
/** A round or flattened arch between two piers along a wall line: the spandrel from the arch up to y1 on both faces and the soffit of the arch, `t` thick. Edge frame: point (ax, az), unit along (ux, uz),
 *  outward normal (nx, nz), offset `off` along the normal; the opening runs c0..c1 along the edge, springs at ys and rises ry. */
const ARC8 = [[-1, 0], [-0.9238795325112867, 0.3826834323650898], [-0.7071067811865476, 0.7071067811865476], [-0.3826834323650898, 0.9238795325112867], [0, 1], [0.3826834323650898, 0.9238795325112867], [0.7071067811865476, 0.7071067811865476], [0.9238795325112867, 0.3826834323650898], [1, 0]];   // a half circle in 8 steps as constants (the endless city's chunks must hash the same on every machine: no Math.sin here)
export function archSpan(mb, ax, az, ux, uz, nx, nz, off, t, c0, c1, ys, ry, y1, info) {
  const a = (c1 - c0) / 2, cm = (c0 + c1) / 2, at = (c, y, o) => [ax + ux * c + nx * o, y, az + uz * c + nz * o], pts = ARC8.map(([cx, sy]) => [cm + a * cx, ys + ry * sy, cx, sy]);
  for (let k = 0; k < 8; k++) {
    const [ca, ya, xa, sa] = pts[k], [cb, yb, xb, sb] = pts[k + 1], mx = (xa + xb) / 2, my = (sa + sb) / 2;
    for (const sg of [1, -1]) { const o = off + (sg * t) / 2; quad(mb, [at(ca, ya, o), at(cb, yb, o), at(cb, y1, o), at(ca, y1, o)], [nx * sg, 0, nz * sg], info); }
    quad(mb, [at(ca, ya, off + t / 2), at(cb, yb, off + t / 2), at(cb, yb, off - t / 2), at(ca, ya, off - t / 2)], [-mx * ux, -my, -mx * uz], info);
  }
}
/** A dormer window on a sloping roof. Frame F, ridge along u; the dormer stands at (u, v0) on a slope of height function ry(v) with slope `sl` (rise per metre toward the ridge), width w, wall height h. */
export function dormer(mb, F, u, v0, dirV, w, h, yb, sl, glassPal, wallPal, roofInfo, seed = 0) {
  const v1 = v0 - dirV * h / Math.max(sl, 0.2), yt = yb + h, hw = w / 2;
  const nrm = [F.vx * dirV, 0, F.vz * dirV], P = (uu, vv, yy) => F.P(uu, vv, yy);
  const gi = inf(KIND.wall, glassPal, seed, bayCode(2.4), floorCode(h + 0.4));
  quad(mb, [P(u - hw, v0, yb - 0.1), P(u + hw, v0, yb - 0.1), P(u + hw, v0, yt), P(u - hw, v0, yt)], nrm, gi, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const pi = plain(wallPal, seed);
  tri(mb, P(u - hw, v0, yb - 0.1), P(u - hw, v0, yt), P(u - hw, v1, yt), [-F.ux, 0, -F.uz], pi); tri(mb, P(u + hw, v0, yb - 0.1), P(u + hw, v0, yt), P(u + hw, v1, yt), [F.ux, 0, F.uz], pi);
  const ov = 0.18; quad(mb, [P(u - hw - 0.1, v0 + dirV * ov, yt), P(u + hw + 0.1, v0 + dirV * ov, yt), P(u + hw + 0.1, v1, yt + 0.04), P(u - hw - 0.1, v1, yt + 0.04)], 'up', roofInfo);
}
/** A stepped (Dutch) gable on a front wall: boxes that narrow as they climb, from y up `rise`, centred on the span A->B. */
export function steppedGable(mb, ax, az, bx, bz, nx, nz, y, rise, nSteps, info, thick = 0.3) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 1) return; const ux = (bx - ax) / L, uz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2, dh = rise / (nSteps + 1);
  for (let k = 0; k <= nSteps; k++) { const wid = (L / 2) * (1 - k / (nSteps + 1)); obox(mb, mx + nx * (thick / 2 - 0.02), mz + nz * (thick / 2 - 0.02), ux, uz, wid, thick / 2, y + k * dh, y + (k + 1) * dh, info); }
  obox(mb, mx + nx * (thick / 2 - 0.02), mz + nz * (thick / 2 - 0.02), ux, uz, 0.18, thick / 2, y + rise, y + rise + 0.7, info);
}
/** A dome (a half sphere, its lower half buried) with an optional spike. */
export function dome(mb, x, y, z, r, info, spike = 0) {
  mb.blob(x, y, z, r, r * 0.95, r, 4, info, 0, 0, 0); if (spike > 0) mb.cyl(x, z, 0.06, 0.02, y + r * 0.9, y + r * 0.9 + spike, 4, info);
}
/** A round tower (minaret, silo, chimney): tapered cylinder with a cap. */
export function tower(mb, x, z, r0, r1, y0, y1, info, capInfo) { mb.cyl(x, z, r0, r1, y0, y1, 8, info); if (capInfo) { mb.cyl(x, z, r1 * 1.6, r1 * 1.6, y1, y1 + 0.4, 8, capInfo); mb.cyl(x, z, r1 * 1.3, 0.04, y1 + 0.4, y1 + 0.4 + r1 * 4.5, 8, capInfo); } }

// ---------------------------------------------------------------- rooftop things
/** A water tank on legs (wood: a barrel with a cone lid) at (x, z) standing on y. */
export function woodTank(mb, x, z, y, r, h, wood, lid) {
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) obox(mb, x + a * r * 0.7, z + b * r * 0.7, 1, 0, 0.06, 0.06, y, y + 1.3, wood);
  obox(mb, x, z, 1, 0, r * 0.95, r * 0.95, y + 1.3, y + 1.4, wood);
  mb.cyl(x, z, r, r, y + 1.4, y + 1.4 + h, 10, wood); mb.cyl(x, z, r * 1.06, 0.05, y + 1.4 + h, y + 1.4 + h + r * 0.75, 10, lid);
}
/** A poly water tank (a squat barrel). */
export function polyTank(mb, x, z, y, r, h, info) { mb.cyl(x, z, r, r, y, y + h, 10, info); mb.cyl(x, z, r, r * 0.55, y + h, y + h + 0.18, 10, info); }
/** A rooftop solar water heater: a tilted dark collector and a white tank lying on its frame. Facing (fx, fz). */
export function solarHeater(mb, x, z, y, fx, fz, collector, tankI) {
  const ux = -fz, uz = fx, w = 0.95, d = 1.7;   // u across, the collector tilts up toward the back
  const p = (a, b, yy) => [x + ux * a - fx * b, yy, z + uz * a - fz * b];
  quad(mb, [p(-w, d / 2, y + 0.95), p(w, d / 2, y + 0.95), p(w, -d / 2, y + 0.18), p(-w, -d / 2, y + 0.18)], 'up', accent(COL.dark));
  obox(mb, x - fx * (d / 2 + 0.1), z - fz * (d / 2 + 0.1), ux, uz, 0.75, 0.3, y + 0.9, y + 1.5, tankI);
  for (const a of [-0.7, 0.7]) obox(mb, x + ux * a - fx * d / 2, z + uz * a - fz * d / 2, ux, uz, 0.04, 0.04, y, y + 0.95, tankI);
}
/** Foliage and trunks, in the roof/plain materials: kinds cypress, olive, plane (broadleaf), pine, bush. */
export function tree(mb, kind, x, z, size, trunkI, leafI) {
  switch (kind) {
    case 'cypress': mb.cyl(x, z, 0.2 * size, 0.1 * size, 0, 1.2 * size, 5, trunkI); mb.cyl(x, z, 0.95 * size, 0.1 * size, 0.8 * size, 9.5 * size, 7, leafI); break;
    case 'pine': mb.cyl(x, z, 0.18 * size, 0.1 * size, 0, 2.2 * size, 5, trunkI); mb.cyl(x, z, 1.9 * size, 0.1 * size, 1.6 * size, 7.6 * size, 7, leafI); break;
    case 'olive': mb.cyl(x, z, 0.28 * size, 0.18 * size, 0, 1.5 * size, 5, trunkI); mb.blob(x, 2.5 * size, z, 2.2 * size, 1.3 * size, 2.1 * size, 3, leafI, 0, 0.5, 1); break;
    case 'bush': mb.blob(x, 0.55 * size, z, 0.9 * size, 0.7 * size, 0.9 * size, size < 0.6 ? 2 : 3, leafI, 0, 0.4, 1); break;
    default: mb.cyl(x, z, 0.24 * size, 0.12 * size, 0, 3.6 * size, 5, trunkI); mb.blob(x, 5.0 * size, z, 2.5 * size, 2.7 * size, 2.5 * size, 4, leafI, 0, 0.3, 1);
  }
}
/** A utility pole. */
export function pole(mb, x, z, h, info) { mb.cyl(x, z, 0.13, 0.09, 0, h, 5, info); obox(mb, x, z, 1, 0, 0.7, 0.05, h - 0.5, h - 0.38, info); }
/** A hanging wire from P to Q (3D) sagging by `sag`, drawn as `n` straight pieces of a thin cross-shaped strand (a flat and an upright ribbon, both sides) so it reads from the street and from above. */
export function wire(mb, P, Q, sag, info, n = 2, th = 0.04) {
  let px = P[0], py = P[1], pz = P[2];
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = P[0] + (Q[0] - P[0]) * t, z = P[2] + (Q[2] - P[2]) * t, y = P[1] + (Q[1] - P[1]) * t - sag * 4 * t * (1 - t), dx = x - px, dz = z - pz, hx = Math.hypot(dx, dz);
    if (hx > 0.02) {
      const sx = -dz / hx * th, sz = dx / hx * th, A0 = [px - sx, py, pz - sz], A1 = [px + sx, py, pz + sz], B0 = [x - sx, y, z - sz], B1 = [x + sx, y, z + sz];
      quad(mb, [A0, A1, B1, B0], 'down', info);
      const C0 = [px, py - th, pz], C1 = [px, py + th, pz], D0 = [x, y - th, z], D1 = [x, y + th, z], nn = [-dz / hx, 0, dx / hx]; quad(mb, [C0, C1, D1, D0], nn, info); quad(mb, [C0, C1, D1, D0], [-nn[0], 0, -nn[2]], info);
    }
    px = x; py = y; pz = z;
  }
}
