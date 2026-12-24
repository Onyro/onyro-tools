// Landmarks of the building grammar. Two ops of the grammar, built from what it already has: masonry walls with no house windows (the facade shader's brick, stone or render: wall kind 5, blank), the arch (an opening with a surround standing proud of the wall and its reveals, round or pointed, lights under one arch with colonnettes between), the roofs (gable, lean-to, pyramid), string courses, cornices and corbels. One system with swappable members: campanile a square shaft, tiers of arched openings that gain lights as they climb, string courses, a clock, slit windows, a door, and a top: spire (a brick pyramid with corner pinnacles, Servi), crenels (a corbelled parapet with merlons, San Domenico), low (a tiled pyramid on eaves: a village campanile, a clock tower), stacked (an octagon on a square, a lantern, a needle and a crown: Westerkerk's kind) church a plan (hall: a nave and a narrower chancel; aisled: lean-to aisles and a clerestory; cross: a transept and a chancel flanked by chapels, San Domenico), lancets between buttresses, a portal and a rose window on the front, the chancel's rose over three lancets, a bell gable when there is no tower, and a tower (the campanile op) at the front, the side or the end A cathedral is a member of it: the cross plan with a dome on the crossing, a rich front (a screen with three portals under gables, turrets, a gallery, a great rose, three gables on top), walls banded in two marbles (wall kind 6) and a striped campanile whose tiers gain a light each, one to six dome the dome family: a body (round, octagonal or a square chapel), a ring roof up to a drum with windows, a dome (half, raised, saucer or pointed; round and smooth on 12 or 16 sides, a cloister vault of flat facets on 6 or 8), ribs, a lantern with its own cupola, a cross; copper, verdigris, lead, tiles, or painted red, blue or white. The cathedral's crossing uses the same parts (buildDome) Knobs come from the rule step (numbers, "$attr", expressions) and are overridden by the building recipe's landmark dials (at.lm, sdk/src/recipes/building.js). Masses at every level of detail, openings and trim at lod 0 only. Arcs come from constant tables (the endless city's chunks must hash the same on every machine: no Math.sin here).
import * as G from './parts.js';
import { KIND } from './mesh.js';
import { obb, mk } from './geom.js';
import { shaderGrid } from './old-facade.js';
import { ARCH } from '../shading/arch.js';
import { r2 } from './rng.js';
const { COL, plain, accent, roofInfo, inf } = G;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

// ---------------------------------------------------------------- constant arcs
const ARC8 = [[-1, 0], [-0.9238795325112867, 0.3826834323650898], [-0.7071067811865476, 0.7071067811865476], [-0.3826834323650898, 0.9238795325112867], [0, 1], [0.3826834323650898, 0.9238795325112867], [0.7071067811865476, 0.7071067811865476], [0.9238795325112867, 0.3826834323650898], [1, 0]];
/** the left half of an equilateral pointed arch (centre at the right spring, radius the span): 180 to 120 degrees */
const PT4 = [[-1, 0], [-0.9659258262890683, 0.25881904510252074], [-0.8660254037844386, 0.5], [-0.7071067811865476, 0.7071067811865476], [-0.5, 0.8660254037844386]];
const turn = (base) => { const out = []; for (let q = 0; q < 4; q++) for (const p of base) { let [c, s] = p; for (let r = 0; r < q; r++) [c, s] = [-s, c]; out.push([c, s]); } return out; };
const C16 = turn([[1, 0], [0.9238795325112867, 0.3826834323650898], [0.7071067811865476, 0.7071067811865476], [0.3826834323650898, 0.9238795325112867]]);
const C12 = turn([[1, 0], [0.8660254037844386, 0.5], [0.5, 0.8660254037844386]]);
const T8 = 0.41421356237309503;                                                    // tan 22.5 degrees: an octagon in a square

// ---------------------------------------------------------------- knobs and frames
/** the step's knobs with their defaults; a landmark dial of the building recipe (at.lm) other than 'style' / -1 wins */
function knobs(d, s, defs) { const lm = d.at.lm ?? {}, o = {}; for (const k in defs) { const dl = lm[k]; o[k] = dl !== undefined && dl !== 'style' && dl !== -1 ? dl : s[k] !== undefined ? d.val(s[k]) : defs[k]; } return o; }
/** a frame in the plan: centre, unit axis u, v = u turned left; P(u, v, y) a world point */
function frame(cx, cz, ux, uz) { const F = { cx, cz, ux, uz, vx: -uz, vz: ux }; F.P = (u, v, y) => [F.cx + F.ux * u + F.vx * v, y, F.cz + F.uz * u + F.vz * v]; return F; }
/** the longest street edge of a footprint (tag 1) */
function frontEdge(poly) { const p = poly.p, t = poly.t, n = t.length; let best = null; for (let i = 0; i < n; i++) { if (t[i] !== 1) continue; const j = (i + 1) % n, dx = p[2 * j] - p[2 * i], dz = p[2 * j + 1] - p[2 * i + 1], L = Math.hypot(dx, dz); if (L > 1e-6 && (!best || L > best.L)) best = { L, nx: dz / L, nz: -dx / L }; } return best; }
/** the footprint's frame: u along its long side; when a short side is the street front, -u (the entrance) faces it */
function frameOf(poly) {
  const ob = obb(poly.p), long = ob.hu >= ob.hv; let ux = long ? ob.ux : ob.vx, uz = long ? ob.uz : ob.vz; const fe = frontEdge(poly);
  if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uz < 0)) { ux = -ux; uz = -uz; }                                  // one way round for every hull order: on a box along x the chancel is at +x
  if (fe && fe.nx * ux + fe.nz * uz > 0.7) { ux = -ux; uz = -uz; }
  const F = frame(ob.cx, ob.cz, ux, uz); F.hu = long ? ob.hu : ob.hv; F.hv = long ? ob.hv : ob.hu; return F;
}
const rectPts = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const octPts = (a) => [[a, -a * T8], [a, a * T8], [a * T8, a], [-a * T8, a], [-a, a * T8], [-a, -a * T8], [-a * T8, -a], [a * T8, -a]];
/** the edges of a counter-clockwise polygon given in a frame's (u, v): each with its plan frame (outward normal to the right of A -> B). Of a rectangle: 0 the -v side, 1 the +u end, 2 the +v side, 3 the -u end */
function edgesOf(F, pts) { const c = pts.map(([u, v]) => F.P(u, v, 0)), n = c.length; return c.map((A, i) => { const B = c[(i + 1) % n], dx = B[0] - A[0], dz = B[2] - A[2], L = Math.hypot(dx, dz) || 1; return { i, ax: A[0], az: A[2], bx: B[0], bz: B[2], L, ux: dx / L, uz: dz / L, nx: dz / L, nz: -dx / L }; }); }
const ringOf = (F, pts) => mk(pts.flatMap(([u, v]) => { const q = F.P(u, v, 0); return [q[0], q[2]]; }));
/** a point on a wall: c metres along the edge, height y, o metres out of it */
const E = (e, c, y, o = 0) => [e.ax + e.ux * c + e.nx * o, y, e.az + e.uz * c + e.nz * o];
/** what every part needs: the mesh, the building seed, the facade coordinates of a point on a wall (so brick and stone run on through the parts at the wall's own scale), dark */
function ctx(d) { const g = shaderGrid(d.at), fh = d.at.floorH, sd = d.at.seed8, X = { d, mb: d.mb, sd, bw: g.bayW, fh, dark: accent(COL.dark, sd), banded: false, rubble: false }; X.uv = (c, y) => [c / g.bayW + (X.rubble ? RUBBLE_U : 0), y / fh]; return X; }
/** a facade coordinate past this many bays tells the shader to lay coursed rubble on blank sandstone (vernacular.js RUBBLE, facade.js rubW): a landmark with `rubble` (a Dales church) builds its walls of it */
const RUBBLE_U = 512;
/** a landmark's white (palette 7): marble on a banded building (a cathedral, its campanile, a baptistery), lime-wash otherwise (a Cycladic chapel): one Library material each (wall kind 7, sdk/src/shading/arch.js) */
const whiteOf = (X) => G.inf(KIND.mat, X.banded ? ARCH.marble : ARCH.lime, X.sd);
/** a flat part of palette p: the landmark's white material for 7, else the palette's plain colour */
const pl = (X, p) => (p === 7 ? whiteOf(X) : plain(p, X.sd));
/** the info of a landmark's walls: banded marble or brick (wall kind 6) when X.banded, white (lime-wash: a Cycladic chapel) for palette 7, else blank masonry */
const wallOf = (X, pal) => (X.banded ? X.d.info(KIND.banded, pal) : pal === 7 ? whiteOf(X) : X.d.info(KIND.blank, pal));
/** the info of carved trim (surrounds, string courses' faces): blank masonry of the trim palette, white marble flat */
const trimOf = (X, t) => (t === 7 ? whiteOf(X) : X.d.info(KIND.blank, t));

// ---------------------------------------------------------------- surfaces
/** a triangle with its own facade coordinates; n hints which way it faces */
function tri3(mb, A, B, C, n, info, ua, ub, uc) {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); if (L < 1e-9) return; nx /= L; ny /= L; nz /= L;
  const flip = nx * n[0] + ny * n[1] + nz * n[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const a = mb.v(A[0], A[1], A[2], nx, ny, nz, ua[0], ua[1], info[0], info[1], info[2], info[3]), b = mb.v(B[0], B[1], B[2], nx, ny, nz, ub[0], ub[1], info[0], info[1], info[2], info[3]), c = mb.v(C[0], C[1], C[2], nx, ny, nz, uc[0], uc[1], info[0], info[1], info[2], info[3]);
  if (flip) mb.tri(a, c, b); else mb.tri(a, b, c);
}
const Z2 = [0, 0];
function quad3(mb, A, B, C, D, n, info, ua = Z2, ub = Z2, uc = Z2, ud = Z2) { tri3(mb, A, B, C, n, info, ua, ub, uc); tri3(mb, A, C, D, n, info, ua, uc, ud); }
/** masonry walls along edges, y0..y1: the facade shader's blank wall (brick, stone or render of the palette), its brick at the true scale */
function masonry(X, edges, y0, y1, pal) { const info = wallOf(X, pal); for (const e of edges) X.mb.wall(e.ax, e.az, e.bx, e.bz, y0, y1, e.L / X.bw, X.rubble ? RUBBLE_U : 0, X.fh, info); }
/** a box standing on a wall (a buttress, a bell gable): c0..c1 along it, o0..o1 out of it, y0..y1, with the wall's facade coordinates so its brick runs on (an untextured box reads as the stone plinth) */
function boxOn(X, e, c0, c1, o0, o1, y0, y1, info) {
  const mb = X.mb, P = (c, y, o) => E(e, c, y, o), U = (c, y) => X.uv(c, y), n = [e.nx, 0, e.nz], s0 = [-e.ux, 0, -e.uz], s1 = [e.ux, 0, e.uz];
  quad3(mb, P(c0, y0, o1), P(c1, y0, o1), P(c1, y1, o1), P(c0, y1, o1), n, info, U(c0, y0), U(c1, y0), U(c1, y1), U(c0, y1));
  quad3(mb, P(c0, y0, o0), P(c0, y0, o1), P(c0, y1, o1), P(c0, y1, o0), s0, info, U(c0 - (o1 - o0), y0), U(c0, y0), U(c0, y1), U(c0 - (o1 - o0), y1));
  quad3(mb, P(c1, y0, o0), P(c1, y0, o1), P(c1, y1, o1), P(c1, y1, o0), s1, info, U(c1 + (o1 - o0), y0), U(c1, y0), U(c1, y1), U(c1 + (o1 - o0), y1));
  quad3(mb, P(c0, y1, o0), P(c1, y1, o0), P(c1, y1, o1), P(c0, y1, o1), [0, 1, 0], info, U(c0, y1), U(c1, y1), U(c1, y1), U(c0, y1));
  if (o0 < 0) quad3(mb, P(c0, y0, o0), P(c1, y0, o0), P(c1, y1, o0), P(c0, y1, o0), [-e.nx, 0, -e.nz], info, U(c0, y0), U(c1, y0), U(c1, y1), U(c0, y1));     // a back too when it stands clear of the wall
}
/** a flat convex polygon on a wall (points [c, y]), o out of it; tex: the wall's facade coordinates (brick runs on), else flat */
function panel(X, e, pts, o, info, tex) { const n = [e.nx, 0, e.nz], W = pts.map(([c, y]) => E(e, c, y, o)), U = pts.map(([c, y]) => (tex ? X.uv(c, y) : Z2)); for (let k = 1; k + 1 < pts.length; k++) tri3(X.mb, W[0], W[k], W[k + 1], n, info, U[0], U[k], U[k + 1]); }
/** a band between two polylines on a wall (the same number of points): its face o1 out, its two edges as reveals from o0 (cen: the middle of the opening, which the inner reveal faces) */
function ring(X, e, inner, outer, o0, o1, info, tex, cen) {
  const n = [e.nx, 0, e.nz], uv = (p) => (tex ? X.uv(p[0], p[1]) : Z2), mb = X.mb;
  for (let k = 0; k + 1 < inner.length; k++) {
    const a = inner[k], b = inner[k + 1], A = outer[k], B = outer[k + 1];
    quad3(mb, E(e, a[0], a[1], o1), E(e, b[0], b[1], o1), E(e, B[0], B[1], o1), E(e, A[0], A[1], o1), n, info, uv(a), uv(b), uv(B), uv(A));
    if (o1 - o0 < 0.005) continue;
    const mc = (a[0] + b[0]) / 2 - cen[0], my = (a[1] + b[1]) / 2 - cen[1], Mc = (A[0] + B[0]) / 2 - cen[0], My = (A[1] + B[1]) / 2 - cen[1];
    quad3(mb, E(e, a[0], a[1], o0), E(e, b[0], b[1], o0), E(e, b[0], b[1], o1), E(e, a[0], a[1], o1), [-e.ux * mc, -my, -e.uz * mc], info, uv(a), uv(b), uv(b), uv(a));
    quad3(mb, E(e, A[0], A[1], o0), E(e, B[0], B[1], o0), E(e, B[0], B[1], o1), E(e, A[0], A[1], o1), [e.ux * Mc, My, e.uz * Mc], info, uv(A), uv(B), uv(B), uv(A));
  }
}

// ---------------------------------------------------------------- the arch
const riseOf = (w, kind, rk = 1) => (kind === 'square' ? 0 : kind === 'pointed' ? 0.8660254037844386 * w * rk : (w / 2) * rk);
/** the head of an opening of span w springing at ys: round (a half circle), pointed (two arcs of the span's radius), square; rk flattens or lifts it */
function headPts(c, ys, w, kind, rk = 1) {
  if (kind === 'square') return [[c - w / 2, ys], [c + w / 2, ys]];
  if (kind === 'pointed') { const L = PT4.map(([x, y]) => [c + w / 2 + w * x, ys + w * y * rk]); return [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [2 * c - x, y])]; }
  return ARC8.map(([x, y]) => [c + (w / 2) * x, ys + (w / 2) * y * rk]);
}
/** an opening's outline from the sill up one side, over the head and down the other */
const outlineAt = (c, y0, ys, w, kind, rk) => [[c - w / 2, y0], ...headPts(c, ys, w, kind, rk), [c + w / 2, y0]];
/**
 * An opening in a wall: a dark panel, a surround s wide standing t proud of the wall with its reveals (brick or stone: o.info), a sill. c along the edge, y0 the sill, w x h the opening.
 * o: kind ('round' | 'pointed' | 'square'), rk, s, t, z (the wall's own offset), info (the surround), fill (the panel), sill (a stone sill: its info). Returns the spring height.
 */
function opening(X, e, c, y0, w, h, o) {
  const kind = o.kind ?? 'round', rk = o.rk ?? 1, s = o.s ?? 0.22, t = o.t ?? 0.1, z = o.z ?? 0, ys = y0 + h - riseOf(w, kind, rk);
  const inner = outlineAt(c, y0, ys, w, kind, rk);
  panel(X, e, inner, z + 0.04, o.fill ?? X.dark, false);
  if (s > 0) ring(X, e, inner, outlineAt(c, y0, ys, w + 2 * s, kind, rk), z, z + t, o.info, true, [c, y0 + h / 2]);
  if (o.sill) { const p = E(e, c, 0, z + 0.11); G.obox(X.mb, p[0], p[2], e.ux, e.uz, w / 2 + s + 0.08, 0.11, y0 - 0.14, y0, o.sill); }
  return ys;
}
/**
 * Lights under one arch (a bifora, a trifora): the outer arch W x H with its surround, the tympanum of wall between it and the lights, n lights springing on the same line with thin rings, stone
 * colonnettes with capitals between them, a sill. One light is a plain opening.
 */
function lights(X, e, c, y0, W, H, n, o) {
  if (n <= 1) return opening(X, e, c, y0, W, H, o);
  const kind = o.kind ?? 'round', rk = o.rk ?? 1, cw = o.cw ?? 0.22, s = o.s ?? 0.24, t = o.t ?? 0.12, z = o.z ?? 0, mb = X.mb, ys = y0 + H - riseOf(W, kind, rk), wl = (W - (n - 1) * cw) / n, trim = o.trim ?? o.info;
  const outer = outlineAt(c, y0, ys, W, kind, rk);
  for (let k = 0; k < n; k++) {                                                      // the tympanum between them is the wall itself
    const cl = c - W / 2 + wl / 2 + k * (wl + cw), inner = outlineAt(cl, y0, ys, wl, kind, rk);
    panel(X, e, inner, z + 0.04, o.fill ?? X.dark, false); ring(X, e, inner, outlineAt(cl, y0, ys, wl + 0.14, kind, rk), z + 0.04, z + 0.08, o.info, true, [cl, y0 + H / 2]);   // each light's ring of the wall's own brick (in the trim's pale stone its 4 cm reveals glinted on the shaded faces)
  }
  for (let k = 1; k < n; k++) { const cc = c - W / 2 + k * (wl + cw) - cw / 2, p = E(e, cc, 0, z + 0.12); G.obox(mb, p[0], p[2], e.ux, e.uz, cw * 0.3, 0.09, y0, ys - 0.14, trim); G.obox(mb, p[0], p[2], e.ux, e.uz, cw * 0.55, 0.13, ys - 0.16, ys + 0.03, trim); }
  ring(X, e, outer, outlineAt(c, y0, ys, W + 2 * s, kind, rk), z, z + t, o.info, true, [c, y0 + H / 2]);
  if (o.sill) { const p = E(e, c, 0, z + 0.12); G.obox(mb, p[0], p[2], e.ux, e.uz, W / 2 + s + 0.1, 0.12, y0 - 0.16, y0, o.sill); }
  return ys;
}
/** a rose window: a dark round, a surround with its reveals, and (big enough) tracery: spokes from a hub to the rim and a ring between */
function rose(X, e, c, yc, R, o) {
  const z = o.z ?? 0, s = o.s ?? 0.3, t = o.t ?? 0.14, circ = (r) => Array.from({ length: 17 }, (_, k) => [c + C16[k % 16][0] * r, yc + C16[k % 16][1] * r]), mb = X.mb, n = [e.nx, 0, e.nz];
  panel(X, e, circ(R).slice(0, 16), z + 0.04, X.dark, false);
  ring(X, e, circ(R), circ(R + s), z, z + t, o.info, true, [c, yc]);
  if (R < 0.6) return;
  const tr = o.trim ?? o.info, w = Math.max(0.045, R * 0.04), r0 = R * 0.16, zt = z + 0.075;
  for (let k = 0; k < 16; k += R > 1.5 ? 1 : 2) { const [cx, sy] = C16[k], px = -sy * w, py = cx * w; quad3(mb, E(e, c + cx * r0 + px, yc + sy * r0 + py, zt), E(e, c + cx * R + px, yc + sy * R + py, zt), E(e, c + cx * R - px, yc + sy * R - py, zt), E(e, c + cx * r0 - px, yc + sy * r0 - py, zt), n, tr); }
  ring(X, e, circ(R * 0.5), circ(R * 0.57), zt + 0.01, zt + 0.01, tr, false, [c, yc]);
  panel(X, e, circ(r0 * 1.15).slice(0, 16), zt + 0.02, tr, false);
}
/** a clock face: a white dial, a dark ring, twelve marks and two hands at ten past ten */
function clockFace(X, e, c, yc, R, z = 0) {
  const mb = X.mb, n = [e.nx, 0, e.nz], dk = X.dark, circ = (r) => Array.from({ length: 17 }, (_, k) => [c + C16[k % 16][0] * r, yc + C16[k % 16][1] * r]);
  panel(X, e, circ(R).slice(0, 16), z + 0.04, pl(X, 7), false);
  ring(X, e, circ(R), circ(R * 1.12), z, z + 0.1, pl(X, 6), false, [c, yc]);
  const bar = (dx, dy, r0, r1, w, oz) => { const px = -dy * w, py = dx * w; quad3(mb, E(e, c + dx * r0 + px, yc + dy * r0 + py, oz), E(e, c + dx * r1 + px, yc + dy * r1 + py, oz), E(e, c + dx * r1 - px, yc + dy * r1 - py, oz), E(e, c + dx * r0 - px, yc + dy * r0 - py, oz), n, dk); };
  for (const [dx, dy] of C12) bar(dx, dy, R * 0.8, R * 0.94, R * 0.035, z + 0.065);
  bar(-0.8660254037844386, 0.5, -R * 0.08, R * 0.5, R * 0.05, z + 0.08); bar(0.8660254037844386, 0.5, -R * 0.1, R * 0.78, R * 0.035, z + 0.095);
}

// ---------------------------------------------------------------- tops
/** a pyramid over a polygon of a frame, from y up `rise` (tex: its masonry runs on, a brick spire) */
function spire(X, F, pts, y, rise, info, tex) {
  const apex = F.P(0, 0, y + rise);
  for (const e of edgesOf(F, pts)) tri3(X.mb, [e.ax, y, e.az], [e.bx, y, e.bz], apex, [e.nx, 0.5, e.nz], info, tex ? X.uv(0, y) : Z2, tex ? X.uv(e.L, y) : Z2, tex ? X.uv(e.L / 2, y + rise) : Z2);
}
/** corbels under an overhang: two stepped blocks every 0.62 m along each edge, their top at y */
function corbels(X, edges, y, out, info) {
  for (const e of edges) { const n = Math.max(2, Math.round(e.L / 0.62)); for (let k = 0; k <= n; k++) { const p = E(e, (k / n) * e.L, 0, out * 0.25), q = E(e, (k / n) * e.L, 0, out * 0.5); G.obox(X.mb, p[0], p[2], e.ux, e.uz, 0.1, out * 0.25, y - 0.75, y - 0.4, info); G.obox(X.mb, q[0], q[2], e.ux, e.uz, 0.1, out * 0.5, y - 0.4, y, info); } }
}
/** a corbelled parapet out `out` round a square shaft of half side a, from y up ph, with merlons mh tall on its rim; returns its top */
function crenels(X, F, a, y, pal, trimI, lod0, o = {}) {
  const out = o.out ?? 0.34, ph = o.ph ?? 0.95, mh = o.mh ?? 1.15, A = a + out, sqA = edgesOf(F, rectPts(-A, A, -A, A)), mb = X.mb, flat = pl(X, pal);
  masonry(X, sqA, y, y + ph, pal); G.capDown(mb, ringOf(F, rectPts(-A, A, -A, A)).p, y, flat); mb.cap(ringOf(F, rectPts(-A, A, -A, A)).p, y + ph, X.d.info(KIND.roof, 0));
  for (const e of sqA) { const m = Math.max(3, Math.round(e.L / 1.3)), mw = (e.L / m) * 0.56; for (let k = 0; k < m; k++) { const p = E(e, ((k + 0.5) / m) * e.L, 0, -0.22); G.obox(mb, p[0], p[2], e.ux, e.uz, mw / 2, 0.22, y + ph, y + ph + mh, flat); } }
  if (lod0) corbels(X, edgesOf(F, rectPts(-a, a, -a, a)), y, out, pl(X, o.corbelPal ?? pal));
  return y + ph + mh;
}
/** a small pinnacle: a square shaft and a little pyramid */
function pinnacle(X, F, u, v, y, h, info) { const p = F.P(u, v, 0), Fp = frame(p[0], p[2], F.ux, F.uz), r = Math.max(0.22, h * 0.13); G.obox(X.mb, p[0], p[2], F.ux, F.uz, r, r, y, y + h * 0.45, info); spire(X, Fp, rectPts(-r * 1.15, r * 1.15, -r * 1.15, r * 1.15), y + h * 0.45, h * 0.55, info, false); }

// ---------------------------------------------------------------- the campanile louvres: timber slats across the belfry lights (the sound out, the rain kept off: every English tower); pinnacles: a small pinnacle on each corner of the battlements and a weathervane on one. A rubble tower is a rural English one: its parapet flush over a string course instead of out on corbels, and a set-off plinth.
const DEF_C = { top: 'spire', belfry: 2, lights: 2, arches: 'round', clock: 0, rising: 1, trim: 6, door: 1, slits: 1, mat: 'tile', banded: 0, rubble: 0, louvres: 0, pinnacles: 0 };
const TIER_W = [0.32, 0.5, 0.62, 0.7, 0.76, 0.8];                                   // a tier's arch across the face by its lights (one to six: Siena's Duomo campanile)
/**
 * A campanile on frame F (centred on the shaft): a square of half side a from y0 up h, then its top. Returns { top, yT } (the shaft's top and the highest point).
 * Every knob is in DEF_C; the church passes its own (and its tower's place) through s.
 */
function buildCampanile(d, s, F, a, y0, H) {
  const K = knobs(d, s, DEF_C), X = ctx(d), mb = X.mb, lod0 = d.lod < 1, pal = s.pal !== undefined ? d.val(s.pal) : d.at.palette, trim = Math.round(K.trim), yT = y0 + H; X.banded = !!K.banded; X.rubble = K.rubble > 0;
  const sq = edgesOf(F, rectPts(-a, a, -a, a)), wallI = wallOf(X, pal), trimI = trimOf(X, trim), trimF = pl(X, trim), kind = K.arches === 'pointed' ? 'pointed' : 'round', spireI = pal === 7 ? pl(X, 7) : d.info(KIND.blank, pal);
  masonry(X, sq, y0, yT, pal);
  let top = yT, ySub = yT - 0.6;
  const iR = roofInfo(K.mat === 'tile' && d.at.roofTone ? d.at.roofTone : K.mat, X.sd);
  if (K.top === 'crenels') {
    const flush = X.rubble, out = flush ? 0.1 : 0.34; top = crenels(X, F, a, yT, pal, trimI, lod0, flush ? { out, ph: 0.75, mh: 0.85, corbelPal: trim } : {}); ySub = yT - (flush ? 0.5 : 1.0);
    if (K.pinnacles) {                                                                // a pinnacle on each corner merlon and a weathervane on one (Grinton)
      const A = a + out - 0.22, mh = flush ? 0.85 : 1.15, yp = top - mh, hp = Math.max(0.9, a * 0.26) + mh;      // from the parapet's top, up through the corner merlon
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pinnacle(X, F, u * A, v * A, yp, hp, trimF);
      if (lod0) { const p = F.P(A, A, 0), yv = yp + hp; G.obox(mb, p[0], p[2], F.ux, F.uz, 0.025, 0.025, yv - 0.1, yv + 1.3, X.dark); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.42, 0.02, yv + 1.0, yv + 1.08, X.dark); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.02, 0.22, yv + 0.8, yv + 0.86, X.dark); }
      top = yp + hp + (lod0 ? 1.3 : 0);
    }
  }
  else if (K.top === 'low') {                                                         // a tiled pyramid on eaves (a village campanile, a clock tower)
    const ov = 0.55, rise = a * 0.8, apex = F.P(0, 0, yT + rise), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const [a1, b1] = C[k], [a2, b2] = C[(k + 1) % 4]; G.tri(mb, F.P(a1 * (a + ov), b1 * (a + ov), yT - 0.12), F.P(a2 * (a + ov), b2 * (a + ov), yT - 0.12), apex, 'up', iR); }
    G.capDown(mb, ringOf(F, rectPts(-a - ov, a + ov, -a - ov, a + ov)).p, yT - 0.12, pl(X, 5)); top = yT + rise;
    if (lod0) for (const e of sq) G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.22, yT - 0.5, yT - 0.12, trimF);
  } else if (K.top === 'stacked') { top = stacked(X, F, a, yT, pal, trim, lod0, K); ySub = yT - 0.6; }
  else {                                                                              // the spire: a steep brick pyramid behind a parapet, pinnacles at the corners, a cross
    const ap = a - 0.15, rise = a * 3.3;
    masonry(X, sq, yT, yT + 0.5, pal); mb.cap(ringOf(F, rectPts(-a, a, -a, a)).p, yT + 0.5, pl(X, pal));
    spire(X, F, rectPts(-ap, ap, -ap, ap), yT + 0.5, rise, spireI, true); top = yT + 0.5 + rise;
    if (lod0) {
      for (const e of sq) G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.14, yT - 0.35, yT, trimF);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pinnacle(X, F, u * (a - 0.3), v * (a - 0.3), yT + 0.5, Math.max(2.2, a * 0.75), trimF);
      const p = F.P(0, 0, 0); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.06, 0.06, top - 0.1, top + 1.6, X.dark); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.45, 0.05, top + 1.0, top + 1.12, X.dark);
    }
  }
  if (!lod0) return { top, yT };
  // a stone plinth
  if (X.rubble) { const ys = y0 + (H >= 10 ? 2.6 : H * 0.22), p = F.P(0, 0, 0); masonry(X, edgesOf(F, rectPts(-a - 0.2, a + 0.2, -a - 0.2, a + 0.2)), y0, ys, pal); G.obox(mb, p[0], p[2], F.ux, F.uz, a + 0.24, a + 0.24, ys, ys + 0.16, trimF); }      // a rural tower's set-off plinth: the base stands out, a weathered course over it
  else for (const e of sq) G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.12, y0, y0 + 0.9, trimF);
  // the belfry: tiers of lights from the top down, fewer lights lower when they rise (Servi: one, two, three), a string course under each tier
  const T = Math.max(0, Math.round(K.belfry)), n = clamp(Math.round(K.lights), 1, 6); let tierH = clamp(a * 1.5, 3.2, 6.5); const room = ySub - y0 - 5;
  if (T && T * tierH > room * 0.8) tierH = Math.max(2.4, (room * 0.8) / T);
  let yLow = ySub;
  for (let k = 0; k < T; k++) {
    const yt = ySub - k * tierH, yb = yt - tierH; if (yb < y0 + 3) break; yLow = yb;
    const nk = K.rising ? Math.max(1, n - Math.floor((k * n) / T)) : n, Wg = 2 * a * TIER_W[nk - 1] * (X.rubble ? 0.62 : 1), Hg = tierH * (X.rubble ? 0.56 : 0.72),      /* a rural tower's belfry lights are small in a broad face (Grinton) */ rk = Math.min(1, (Hg * 0.45) / riseOf(Wg, kind));
    for (const e of sq) lights(X, e, e.L / 2, yb + tierH * 0.12, Wg, Hg, nk, { kind, rk, info: wallI, trim: trimF, s: 0.24, t: 0.12, sill: trimF, cw: 0.22 });
    if (K.louvres) {                                                                  // louvre boards across each light up to its spring, weathered timber over the dark (the head stays open)
      const y0l = yb + tierH * 0.12, ysp = y0l + Hg - riseOf(Wg, kind, rk), wl = nk > 1 ? (Wg - (nk - 1) * 0.22) / nk : Wg, louI = inf(KIND.roof, 4, X.sd, 255);      // the weathered grey timber of the machiya's lattice
      for (const e of sq) for (let q = 0; q < nk; q++) { const cl = e.L / 2 - Wg / 2 + wl / 2 + q * (wl + 0.22); for (let y = y0l + 0.14; y < ysp - 0.04; y += 0.19) boxOn(X, e, cl - wl / 2 + 0.02, cl + wl / 2 - 0.02, 0.05, 0.085, y - 0.035, y + 0.03, louI); }
    }
    for (const e of sq) G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.1, yb - 0.1, yb + 0.12, trimF);
  }
  let yClock = yLow;
  if (K.clock && K.top !== 'stacked') { const R = Math.min(a * 0.5, 1.7), yc = yLow - R - 0.9; if (yc - R > y0 + 4) { for (const e of sq) clockFace(X, e, e.L / 2, yc, R); yClock = yc - R - 0.3; } }
  if (K.slits) for (let y = y0 + 4.5, k = 0; y + 1.4 < yClock - 1.2; y += 5.2, k++) for (const e of [sq[k % 4], sq[(k + 2) % 4]]) opening(X, e, e.L / 2, y, 0.26, 1.2, { kind: 'round', s: 0.12, t: 0.06, info: trimI });
  if (K.door) { const e = sq[3], zr = X.rubble ? 0.2 : 0, hd = X.rubble ? Math.min(2.3, (H >= 10 ? 2.6 : H * 0.22) - 0.25) : Math.min(3.0, a * 0.9 + 0.6); opening(X, e, e.L / 2, y0, Math.min(1.5, a * 0.5, hd * 0.55), hd, { kind, s: 0.3, t: 0.12, z: zr, info: trimI, fill: accent(COL.dark, X.sd) }); }      // a rubble tower's door in its plinth
  return { top, yT };
}
/** stacked stages (Westerkerk's kind): a square stone stage with clocks, an open octagon, a smaller octagon, a lantern, a lead needle and a gilt crown */
function stacked(X, F, a, y, pal, trim, lod0, K) {
  const mb = X.mb, trimI = X.d.info(KIND.blank, trim), trimF = pl(X, trim), lead = roofInfo('slate', X.sd), gold = accent(COL.yellow, X.sd), sq = edgesOf(F, rectPts(-a, a, -a, a));
  const k = 1.4, yA = y + a * 1.35 * k; masonry(X, sq, y, yA, trim);               // k: the stages taller and wider than the first round's
  if (lod0) { for (const e of sq) { G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.3, yA - 0.35, yA, trimF); G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.18, y, y + 0.3, trimF); if (K.clock) clockFace(X, e, e.L / 2, (y + yA) / 2, Math.min(a * 0.55, (yA - y) * 0.36)); } }
  mb.cap(ringOf(F, rectPts(-a - 0.3, a + 0.3, -a - 0.3, a + 0.3)).p, yA, pl(X, trim));
  const stage = (r, y0, h, info, open) => {
    const es = edgesOf(F, octPts(r)); masonry(X, es, y0, y0 + h, info);
    if (lod0) for (const e of es) { if (open) opening(X, e, e.L / 2, y0 + h * 0.18, e.L * 0.5, h * 0.62, { kind: 'round', s: 0.12, t: 0.08, info: trimI }); G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.2, y0 + h - 0.3, y0 + h, trimF); }
    mb.cap(ringOf(F, octPts(r + 0.2)).p, y0 + h, pl(X, trim)); return y0 + h;
  };
  const r1 = a * 0.94, yB = stage(r1, yA, a * 1.5 * k, trim, true), yC = stage(r1 * 0.78, yB, a * 1.1 * k, trim, true), yD = stage(r1 * 0.58, yC, a * 0.8 * k, 5, true), rise = a * 2.4 * k;
  spire(X, F, octPts(r1 * 0.6), yD, rise, lead, false);
  const top = yD + rise, p = F.P(0, 0, 0);
  if (lod0) { mb.blob(p[0], top + 0.45, p[2], 0.5, 0.42, 0.5, 3, gold); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.05, 0.05, top + 0.8, top + 2.2, gold); }
  return top + 0.9;
}
/** the grammar op: a campanile on the footprint (a square of its shorter side, at most 13 m) */
export function campanile(d, s) {
  const F = frameOf(d.poly), a = Math.min(F.hv, F.hu, s.half !== undefined ? d.val(s.half) : 6.5), H = s.h !== undefined ? d.val(s.h) : Math.max(4, (s.floors !== undefined ? d.val(s.floors) : d.at.floors) * d.at.floorH);
  if (knobs(d, s, DEF_C).top === 'vela') { velaTower(d, s, F, Math.min(F.hu, s.half !== undefined ? d.val(s.half) : 6.5), H); return; }      // a wall: as wide as the footprint's long side
  const r = buildCampanile(d, s, F, a, 0, H), poly = ringOf(F, rectPts(-a, a, -a, a));
  if (d.pending) d.ledge(); d.prism = { poly, y0: 0, y1: r.yT }; d.top = { poly, y: r.yT }; d.y = r.yT; d.height = Math.max(d.height ?? 0, r.top); d.rf = null; if (!d.first) d.first = poly;
}
/* the bell tower's top 'vela': no shaft, a wall of the tower's width and 0.6 m thick up to H with a plinth, then the bell gable (velaWall) of `lights` arches */
function velaTower(d, s, F, a, H) {
  const K = knobs(d, s, DEF_C), X = ctx(d), pal = s.pal !== undefined ? d.val(s.pal) : d.at.palette, trim = Math.round(K.trim), nb = clamp(Math.round(K.lights), 1, 5), t2 = 0.3;
  const w = clamp((2 * a - 0.5) / (nb * 1.45 + 0.45), 0.7, 1.5), p = w * 0.45, W = nb * w + (nb + 1) * p, hw = W / 2, iR = roofInfo(K.mat === 'tile' && d.at.roofTone ? d.at.roofTone : K.mat, X.sd);
  masonry(X, edgesOf(F, rectPts(-hw, hw, -t2, t2)), 0, H, pal); X.mb.cap(ringOf(F, rectPts(-hw, hw, -t2, t2)).p, H, pl(X, pal));
  if (d.lod < 1) {        // a stone base of laid blocks with a weathered course over it, and stone string courses across the shaft (it read as a plain red slab)
    const yb = Math.min(1.25, H * 0.12), ring = (o) => edgesOf(F, rectPts(-hw - o, hw + o, -t2 - o, t2 + o)), trimF = pl(X, trim);
    masonry(X, ring(0.12), 0, yb, trim); X.mb.cap(ringOf(F, rectPts(-hw - 0.12, hw + 0.12, -t2 - 0.12, t2 + 0.12)).p, yb, trimF);
    for (const e of ring(0.12)) G.band3(X.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.06, yb - 0.02, yb + 0.14, trimF);
    for (const f of [0.38, 0.7]) if (H * f > yb + 1.5) for (const e of ring(0)) G.band3(X.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.07, H * f - 0.07, H * f + 0.07, trimF);
    for (const e of ring(0)) G.band3(X.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.09, H - 0.18, H, trimF);
  }
  const A0 = F.P(-hw, 0, 0), B0 = F.P(hw, 0, 0), e = { ax: A0[0], az: A0[2], bx: B0[0], bz: B0[2], L: W, ux: F.ux, uz: F.uz, nx: F.uz, nz: -F.ux };
  const top = velaWall(X, e, hw, H, nb, { w, p, t: 2 * t2, h: w * 1.75, base: 0.35, wallI: wallOf(X, pal), trimI: trimOf(X, trim), iR }), poly = ringOf(F, rectPts(-hw, hw, -t2, t2));
  if (d.pending) d.ledge(); d.prism = { poly, y0: 0, y1: H }; d.top = { poly, y: H }; d.y = H; d.height = Math.max(d.height ?? 0, top); d.rf = null; if (!d.first) d.first = poly;
}

// ---------------------------------------------------------------- the church
const DEF_CH ={ plan: 'hall', tower: 'front', rose: 1, arches: 'pointed', buttresses: 1, trim: 6, pitch: 0.32, towerH: 2.2, bellcote: 1, mat: 'tile', top: 'spire', belfry: 1, lights: 2, clock: 0, dome: 'none', front: 'plain', banded: 0, domeMat: 'lead', lantern: 1, ribs: 0, rubble: 0 };
/**
 * A church on the footprint: u along its long side, the front (the entrance) at -u, the chancel at +u. Parts are boxes in the footprint's frame that overlap by 0.3 m where they meet (no two faces
 * share a plane): { u0, u1, v0, v1, h, roof: 'u' (a gable along u) | 'v' (across) | 'shed' (a lean-to rising toward the middle), role }.
 */
export function church(d, s) {
  const K = knobs(d, s, DEF_CH), F = frameOf(d.poly), hu = F.hu, hv = F.hv, L = 2 * hu, W = 2 * hv, X = ctx(d), mb = X.mb, lod0 = d.lod < 1; X.banded = !!K.banded; X.rubble = K.rubble > 0;
  const pal = s.pal !== undefined ? d.val(s.pal) : d.at.palette, H = s.h !== undefined ? d.val(s.h) : Math.max(3, d.at.floors * d.at.floorH), kind = K.arches === 'round' ? 'round' : 'pointed';
  const trim = Math.round(K.trim), wallI = wallOf(X, pal), trimI = trimOf(X, trim), trimF = pl(X, trim), iR = roofInfo(K.mat === 'tile' && d.at.roofTone ? d.at.roofTone : K.mat, X.sd);
  const tw = K.tower, T = tw === 'none' ? 0 : clamp(Math.min(W * 0.32, L * 0.24), 3.2, 9), parts = [];
  const uF = -hu + (tw === 'front' ? T * 0.8 : 0), vS = tw === 'side' ? T - 0.3 : 0, plan = K.plan;
  let nave, tower = null, chancel;
  if (plan === 'cross') {
    const Lc = clamp(L * 0.12, 3, 10), Lt = clamp(L * 0.2, 5, 16), uT1 = hu - Lc, uT0 = uT1 - Lt, Wn = W * 0.56, Wc = W * 0.3;
    nave = { u0: uF, u1: uT0 + 0.3, v0: -Wn / 2, v1: Wn / 2, h: H, roof: 'u', role: 'nave' }; parts.push(nave, { u0: uT0, u1: uT1, v0: -hv, v1: hv, h: H, roof: 'v', role: 'transept' });
    chancel = { u0: uT1 - 0.3, u1: hu, v0: -Wc / 2, v1: Wc / 2, h: H * 0.86, roof: 'u', role: 'chancel' }; parts.push(chancel);
    for (const sg of tw === 'end' ? [1] : [-1, 1]) { const a0 = Wc / 2 - 0.3, a1 = Math.min(hv - 0.6, W * 0.36); if (a1 - a0 > 1.5) parts.push({ u0: uT1 - 0.3, u1: uT1 + Lc * 0.7, v0: sg < 0 ? -a1 : a0, v1: sg < 0 ? -a0 : a1, h: H * 0.5, roof: 'shed', role: 'chapel', side: sg }); }
    if (tw === 'end') { const u0 = Math.min(uT1 - 0.3, hu - T); tower = { u0, u1: u0 + T, v0: -hv - 0.3, v1: -hv - 0.3 + T }; }      // in the corner of the transept and the chancel (San Domenico's stands there)
    if (tw === 'cross') tower = { u0: uT0 + 0.3 - T, u1: uT0 + 0.3, v0: nave.v1 - 0.3, v1: nave.v1 - 0.3 + T };                    // in the corner of the nave and the transept (Siena's Duomo)
  } else {
    const Lc = clamp(L * 0.16, 2.2, 10), aisled = plan === 'aisled', vMid = -vS / 2, Wb = W - vS, Wn = aisled ? Wb * 0.5 : Wb, Wc = (aisled ? Wn : Wb) * 0.66;
    nave = { u0: uF, u1: hu - Lc + 0.3, v0: vMid - Wn / 2, v1: vMid + Wn / 2, h: H, roof: 'u', role: 'nave' }; parts.push(nave);
    chancel = { u0: hu - Lc, u1: hu, v0: vMid - Wc / 2, v1: vMid + Wc / 2, h: H * (aisled ? 0.86 : 0.84), roof: 'u', role: 'chancel' }; parts.push(chancel);
    if (aisled) for (const sg of [-1, 1]) parts.push({ u0: uF + 0.3, u1: hu - Lc - 0.3, v0: sg < 0 ? -hv : nave.v1 - 0.3, v1: sg < 0 ? nave.v0 + 0.3 : hv - vS, h: H * 0.5, roof: 'shed', role: 'aisle', side: sg });
    if (tw === 'end') tower = { u0: hu - Lc - 0.3, u1: hu - Lc - 0.3 + T, v0: chancel.v0 - 0.4 - T, v1: chancel.v0 - 0.4 };
  }
  if (tw === 'front') tower = { u0: -hu, u1: -hu + T, v0: (nave.v0 + nave.v1) / 2 - T / 2, v1: (nave.v0 + nave.v1) / 2 + T / 2 };
  if (tw === 'side') tower = { u0: -hu - 0.3, u1: -hu - 0.3 + T, v0: hv - T, v1: hv };
  // ---- masses: masonry walls and roofs (every level of detail)
  let height = H;
  for (const p of parts) {
    p.edges = edgesOf(F, rectPts(p.u0, p.u1, p.v0, p.v1)); masonry(X, p.edges, 0, p.h, pal);
    const c = F.P((p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2, 0), su = (p.u1 - p.u0) / 2, sv = (p.v1 - p.v0) / 2, ov = 0.35;
    if (p.roof === 'shed') {                                                         // a lean-to: its frame's v points at the middle, so the roof rises toward it
      const mid = (p.v0 + p.v1) / 2 < (nave.v0 + nave.v1) / 2 ? 1 : -1, Fs = frame(c[0], c[2], mid * F.ux, mid * F.uz); Fs.hu = su; Fs.hv = sv; const rise = Math.min(sv * 0.55, H - p.h - 0.5);
      G.shed(mb, Fs, p.h, rise, ov, iR, null); p.rise = rise; p.F = Fs;
      for (const sg of [-1, 1]) tri3(mb, Fs.P(sg * su, -sv, p.h), Fs.P(sg * su, sv, p.h), Fs.P(sg * su, sv, p.h + rise), [sg * Fs.ux, 0, sg * Fs.uz], wallI, X.uv(0, p.h), X.uv(2 * sv, p.h), X.uv(2 * sv, p.h + rise));
      height = Math.max(height, p.h + rise); continue;
    }
    const alongU = p.roof === 'u', Fg = alongU ? frame(c[0], c[2], F.ux, F.uz) : frame(c[0], c[2], F.vx, F.vz); Fg.hu = alongU ? su : sv; Fg.hv = alongU ? sv : su;
    const rise = Math.min(Fg.hv * K.pitch, 9); G.gable(mb, Fg, p.h, rise, ov, iR, null); p.rise = rise; p.F = Fg; height = Math.max(height, p.h + rise);
    for (const sg of [-1, 1]) tri3(mb, Fg.P(sg * Fg.hu, -Fg.hv, p.h), Fg.P(sg * Fg.hu, Fg.hv, p.h), Fg.P(sg * Fg.hu, 0, p.h + rise), [sg * Fg.ux, 0, sg * Fg.uz], wallI, X.uv(0, p.h), X.uv(2 * Fg.hv, p.h), X.uv(Fg.hv, p.h + rise));
    if (lod0) for (const e of p.edges) G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.12, p.h - 0.32, p.h, trimF);     // a brick cornice under the eaves
  }
  // ---- the tower: the campanile op on its own frame (its door is the portal when it stands at the front)
  if (tower) {
    const c = F.P((tower.u0 + tower.u1) / 2, (tower.v0 + tower.v1) / 2, 0), Ft = frame(c[0], c[2], F.ux, F.uz);
    const r = buildCampanile(d, { ...s, top: K.top, belfry: K.belfry, lights: K.lights, arches: K.arches, clock: K.clock, trim, mat: K.mat, door: tw === 'front' ? 1 : 0, pal, banded: K.banded, rubble: K.rubble }, Ft, T / 2, 0, Math.max(H * K.towerH, H + 6));
    height = Math.max(height, r.top);
  }
  // ---- a dome on the crossing (a cathedral): a hexagonal tiburio through the roofs, then the dome family's drum, dome and lantern (buildDome)
  if (plan === 'cross' && K.dome !== 'none') {
    const tr = parts.find((p) => p.role === 'transept'), Rc = Math.min(nave.v1 - nave.v0, tr.u1 - tr.u0) / 2, c = F.P((tr.u0 + tr.u1) / 2, 0, 0), Fd = frame(c[0], c[2], F.ux, F.uz), yt = H + (nave.rise ?? 0) + 0.6;
    const hex = polyPts(6, Rc); masonry(X, edgesOf(Fd, hex), H - 1, yt, pal); mb.cap(ringOf(Fd, hex).p, yt, pl(X, pal));
    if (lod0) for (const e of edgesOf(Fd, hex)) { G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.26, yt - 0.45, yt, trimF); for (let k = 0; k < 3; k++) opening(X, e, e.L * (k + 1) / 4, yt - 3.2, Math.min(0.7, e.L * 0.12), 2.2, { kind: 'round', s: 0.1, t: 0.06, info: trimI }); }
    height = Math.max(height, buildDome(X, Fd, { n: 12, R: Rc * 0.8, y: yt, h: Rc * 0.42, shape: K.dome, ribs: K.ribs, lantern: K.lantern, mat: K.domeMat, pal, trimI, trimF, kind: 'round', windows: 1, cross: 1 }));
  }
  if (K.front === 'rich' && tw !== 'front') height = Math.max(height, richFront(X, nave.edges[3], H, nave.rise ?? 0, { wallI, trimI, trimF, kind, lod0, screenI: d.info(KIND.blank, trim) }));
  const navePoly = ringOf(F, rectPts(nave.u0, nave.u1, nave.v0, nave.v1));
  if (d.pending) d.ledge(); d.prism = { poly: navePoly, y0: 0, y1: H }; d.top = { poly: navePoly, y: H }; d.y = H; d.height = Math.max(d.height ?? 0, height); if (!d.first) d.first = navePoly;
  d.rf = nave.F ? { type: 'gable', F: nave.F, y: H, rise: nave.rise, dirV: 1 } : null;
  if (!lod0) return;
  // ---- openings and trim (near only)
  const lancet = (e, c, y0, w, h) => opening(X, e, c, y0, w, h, { kind, s: 0.2, t: 0.1, info: wallI, sill: trimF });
  const bays = (p, e, c0, c1, o) => {                                               // lancets in bays along a wall between c0 and c1, buttresses between them
    const len = c1 - c0; if (len < 2.5) return; const bay = clamp(p.h * 0.34, 3.0, 7), nb = Math.max(1, Math.round(len / bay)), bl = len / nb;
    for (let k = 0; k < nb; k++) { const c = c0 + (k + 0.5) * bl, w = Math.min(o.wMax ?? 1.8, bl * 0.3); if (o.round) opening(X, e, c, o.y0, w, o.h, { kind: 'round', s: 0.18, t: 0.08, info: wallI, sill: trimF }); else lancet(e, c, o.y0, w, o.h); }
    if (K.buttresses && o.buttress !== false) for (let k = 0; k <= nb; k++) { const c = clamp(c0 + k * bl, 0.4, e.L - 0.4); boxOn(X, e, c - 0.36, c + 0.36, 0, 0.48, 0, p.h * 0.55, wallI); boxOn(X, e, c - 0.3, c + 0.3, 0, 0.3, p.h * 0.55, p.h - 0.4, wallI); }
  };
  const aisleOf = (sg) => parts.find((p) => p.role === 'aisle' && p.side === sg);
  for (const p of parts) {
    const [eS0, eEnd, eS1, eFront] = p.edges;
    if (p.role === 'nave') {
      for (const [e, sg] of [[eS0, -1], [eS1, 1]]) {
        const ai = aisleOf(sg);
        if (ai) bays(p, e, 0.8, e.L - 0.8, { y0: ai.h + ai.rise + 0.45, h: Math.max(1.2, (H - ai.h - ai.rise - 0.9) * 0.7), wMax: 1.1, round: true, buttress: false });   // the clerestory
        else bays(p, e, 0.8, e.L - 0.8, { y0: H * 0.3, h: H * 0.5 });
      }
      if (K.front === 'rich') { /* the screen front drew its own portals and rose (above) */ }
      else if (tw !== 'front') {                                                      // the front: a portal, a rose window over it
        const c = eFront.L / 2, dw = clamp(eFront.L * 0.13, 1.4, 3.2), dh = clamp(H * 0.32, 2.6, 6.5);
        opening(X, eFront, c, 0, dw, dh, { kind, s: 0.5, t: 0.24, info: trimI, fill: accent(COL.dark, X.sd) });
        if (K.rose) { const R = clamp(Math.min(eFront.L * 0.15, (H - dh) * 0.3), 0.6, 3.4), yc = Math.min(H + p.rise * 0.3 - R - 0.5, dh + 0.9 + R + (H - dh - 2 * R) * 0.35); rose(X, eFront, c, yc, R, { info: trimI, trim: trimF }); }
        else { const R = clamp(eFront.L * 0.06, 0.4, 1.0); rose(X, eFront, c, Math.min(H + p.rise * 0.4, dh + 1.5 + R), R, { info: trimI, trim: trimF }); }
      }
    } else if (p.role === 'aisle') { bays(p, p.side < 0 ? eS0 : eS1, 0.6, eS0.L - 0.6, { y0: p.h * 0.25, h: p.h * 0.52, wMax: 1.4 }); lancet(eFront, eFront.L / 2, p.h * 0.3, Math.min(1.2, eFront.L * 0.25), p.h * 0.48); }
    else if (p.role === 'transept') {
      const Wc = chancel.v1 - chancel.v0, side = (eEnd.L - Wc) / 2, nl = Math.max(1, Math.floor(side / 3.6));          // the end wall over the chapels: tall lancets either side of the chancel
      for (let k = 0; k < nl; k++) { const c = (side * (k + 0.5)) / nl; lancet(eEnd, c, H * 0.58, Math.min(1.6, side / nl * 0.34), H * 0.3); lancet(eEnd, eEnd.L - c, H * 0.58, Math.min(1.6, side / nl * 0.34), H * 0.3); }
      for (const e of [eS0, eS1]) { const w = Math.min(1.5, e.L * 0.12); lancet(e, e.L / 2 - w * 0.9, H * 0.3, w, H * 0.45); lancet(e, e.L / 2 + w * 0.9, H * 0.3, w, H * 0.45); rose(X, e, e.L / 2, H * 0.3 + H * 0.45 + Math.min(1.2, w) + 0.8, Math.min(1.2, w), { info: trimI, trim: trimF }); }
      if (K.buttresses) for (const e of [eS0, eS1]) for (const c of [0.5, e.L - 0.5]) boxOn(X, e, c - 0.4, c + 0.4, 0, 0.6, 0, H - 0.6, wallI);
    } else if (p.role === 'chancel') {                                                 // the east end: three lancets, the rose window over them
      const e = eEnd, Wc = e.L, w = clamp(Wc * 0.09, 0.55, 1.5), y0 = p.h * 0.14, h = p.h * 0.46;
      lancet(e, Wc / 2, y0, w, h); lancet(e, Wc / 2 - w * 1.9, y0, w, h * 0.82); lancet(e, Wc / 2 + w * 1.9, y0, w, h * 0.82);
      if (K.rose) { const lim = p.h + p.rise * 0.5, base = y0 + h + 0.75; let R = clamp(Wc * 0.2, 0.6, 3.2); if (base + 2 * R > lim) R = (lim - base) / 2; if (R > 0.45) rose(X, e, Wc / 2, base + R, R, { info: trimI, trim: trimF }); }
      for (const e2 of [eS0, eS1]) if (e2.L > 3) bays(p, e2, 0.6, e2.L - 0.9, { y0: p.h * 0.3, h: p.h * 0.48, wMax: 1.2 });
    } else if (p.role === 'chapel') { lancet(eEnd, eEnd.L / 2, p.h * 0.18, Math.min(1.1, eEnd.L * 0.2), p.h * 0.56); }
  }
  // ---- a bell gable on the front when there is no tower: a wall over the apex with arched openings and bells, a little gable on it, a cross
  if (!tower && K.bellcote && nave.F) {
    const e = nave.edges[3];
    d.height = Math.max(d.height, bellGable(X, e, e.L / 2, H + nave.rise * 0.55, H + nave.rise + 2.2, e.L > 7 ? 2 : 1, wallI, trimI, iR));
  }
}
/** a bell gable on wall e at c (a church's front, a chapel's): a wall from yb to yt, its face 12 cm proud, nb arched openings with bells, a little gable roof (iR), a cross; returns its top */
function bellGable(X, e, c, yb, yt, nb, wallI, trimI, iR) {
  const mb = X.mb, bw = nb * 0.85 + 0.35, p = E(e, c, 0, -0.1);
  boxOn(X, e, c - bw / 2, c + bw / 2, -0.32, 0.12, yb, yt, wallI);
  for (let k = 0; k < nb; k++) { const cb = c - bw / 2 + 0.35 / 2 + 0.425 + k * 0.85, y0 = yt - 1.75; opening(X, e, cb, y0, 0.6, 1.25, { kind: 'round', s: 0.1, t: 0.06, z: 0.12, info: trimI }); const q = E(e, cb, 0, 0.24); mb.cyl(q[0], q[2], 0.27, 0.1, y0 + 0.35, y0 + 0.82, 8, accent(COL.dark, X.sd)); }
  const Fc = frame(p[0], p[2], e.ux, e.uz); Fc.hu = bw / 2 + 0.08; Fc.hv = 0.3; G.gable(mb, Fc, yt, 0.42, 0.08, iR, wallI);
  G.obox(mb, p[0], p[2], e.ux, e.uz, 0.05, 0.05, yt + 0.4, yt + 1.5, X.dark); G.obox(mb, p[0], p[2], e.ux, e.uz, 0.3, 0.05, yt + 1.1, yt + 1.2, X.dark);
  return yt + 1.5;
}
/*
 * A bell gable standing free: a wall t thick along edge e, centred c metres along it, from yb; nb round arches right
 * through it (the sky shows through) on piers, a bell on a yoke in each, a brick cornice, a tiled gable across the top falling to both ends, a cross. Its faces carry the wall's facade coordinates,
 * so the brick runs on. o: { w (an arch's span), p (a pier), t, h (sill to spring), base (the wall under the sills), wallI, trimI, iR }. Returns its top.
 */
function velaWall(X, e, c, yb, nb, o) {
  const mb = X.mb, w = o.w ?? 0.9, p = o.p ?? Math.max(0.36, w * 0.45), t2 = (o.t ?? 0.5) / 2, h = o.h ?? 1.35, W = nb * w + (nb + 1) * p, cL = c - W / 2, cR = c + W / 2, r = w / 2;
  const ys0 = yb + (o.base ?? 0.5), ysp = ys0 + h - r, yA = ys0 + h + 0.32, wallI = o.wallI, U = (cc, y) => X.uv(cc, y);
  boxOn(X, e, cL, cR, -t2, t2, yb, ys0, wallI);
  for (let k = 0; k <= nb; k++) { const c0 = cL + k * (w + p); boxOn(X, e, c0, c0 + p, -t2, t2, ys0, ysp, wallI); }
  for (const sg of [1, -1]) {                                                       // the head over the arches, front and back: over each pier a strip, over each arch two fans and a triangle
    const oo = sg * t2, n = [e.nx * sg, 0, e.nz * sg];
    for (let k = 0; k <= nb; k++) { const c0 = cL + k * (w + p); quad3(mb, E(e, c0, ysp, oo), E(e, c0 + p, ysp, oo), E(e, c0 + p, yA, oo), E(e, c0, yA, oo), n, wallI, U(c0, ysp), U(c0 + p, ysp), U(c0 + p, yA), U(c0, yA)); }
    for (let k = 0; k < nb; k++) {
      const cc = cL + p + k * (w + p) + r, A = ARC8.map(([x, y]) => [cc + r * x, ysp + r * y]), cl = [cc - r, yA], cr = [cc + r, yA], W3 = (q) => E(e, q[0], q[1], oo);
      for (let i = 0; i < 4; i++) tri3(mb, W3(cl), W3(A[i]), W3(A[i + 1]), n, wallI, U(...cl), U(...A[i]), U(...A[i + 1]));
      for (let i = 4; i < 8; i++) tri3(mb, W3(cr), W3(A[i]), W3(A[i + 1]), n, wallI, U(...cr), U(...A[i]), U(...A[i + 1]));
      tri3(mb, W3(cl), W3(A[4]), W3(cr), n, wallI, U(...cl), U(...A[4]), U(...cr));
      if (sg > 0) for (let i = 0; i < 8; i++) { const a = A[i], b = A[i + 1], mc = (a[0] + b[0]) / 2 - cc, my = (a[1] + b[1]) / 2 - ysp;      // the soffit, facing into the arch
        quad3(mb, E(e, a[0], a[1], t2), E(e, b[0], b[1], t2), E(e, b[0], b[1], -t2), E(e, a[0], a[1], -t2), [-e.ux * mc, -my, -e.uz * mc], wallI, U(a[0], a[1]), U(b[0], b[1]), U(b[0], b[1]), U(a[0], a[1])); }
    }
  }
  for (const [cc, sg] of [[cL, -1], [cR, 1]]) quad3(mb, E(e, cc, ysp, -t2), E(e, cc, ysp, t2), E(e, cc, yA, t2), E(e, cc, yA, -t2), [e.ux * sg, 0, e.uz * sg], wallI, U(cc, ysp), U(cc, ysp), U(cc, yA), U(cc, yA));
  boxOn(X, e, cL - 0.07, cR + 0.07, -t2 - 0.07, t2 + 0.07, yA - 0.16, yA, o.trimI ?? wallI);      // a brick cornice
  for (let k = 0; k < nb; k++) {                                                    // a bell on a yoke under each arch
    const cc = cL + p + k * (w + p) + r, q = E(e, cc, 0, 0), yy = ysp + r * 0.62, rb = Math.min(0.32, w * 0.33);
    G.obox(mb, q[0], q[2], e.ux, e.uz, 0.05, t2, yy, yy + 0.09, X.dark); mb.cyl(q[0], q[2], rb, rb * 0.4, yy - rb * 1.9, yy, 8, X.dark);
  }
  const pc = E(e, c, 0, 0), Fc = frame(pc[0], pc[2], e.nx, e.nz); Fc.hu = t2 + 0.07; Fc.hv = W / 2 + 0.07; const rise = W * 0.17;
  G.gable(mb, Fc, yA, rise, 0.14, o.iR, wallI);
  G.obox(mb, pc[0], pc[2], e.ux, e.uz, 0.05, 0.05, yA + rise - 0.1, yA + rise + 1.1, X.dark); G.obox(mb, pc[0], pc[2], e.ux, e.uz, 0.3, 0.05, yA + rise + 0.7, yA + rise + 0.8, X.dark);
  return yA + rise + 1.1;
}
/* a bell gable on a house's roof: across the ridge at the end the chimneys leave, standing from below the slope, its arches clear of the ridge */
function bellgable(d, s) {
  const rf = d.rf; if (d.lod >= 1 || !rf || !rf.F || !['gable', 'hip'].includes(rf.type) || d.roofUsed === -1) return;
  // rare and never two side by side: one candidate spot in every `every` metres square of the town, drawn by `chance`; only the house whose roof covers that spot gets one (the spot kept off the square's edges, so two are at least about every / 3 apart). Positions in the scene's frame (lot.ox/oz: a recipe building's own centre)
  { const ev = d.val(s.every ?? 44), L = d.lot ?? {}, th = (L.theme ?? 0) | 0, bx = (L.ox ?? 0) + r2(th, 1, 0xac) * ev, bz = (L.oz ?? 0) + r2(th, 2, 0xac) * ev;      // the grid shifted by the seed (a recipe row sits at the origin)
    const gx = Math.floor((bx + rf.F.cx) / ev), gz = Math.floor((bz + rf.F.cz) / ev);
    if (r2(gx * 7919 + th, gz * 104729, 0xa9) > d.val(s.chance ?? 0.5)) return;
    const sx = (gx + 0.2 + 0.6 * r2(gx, gz + th * 31, 0xaa)) * ev - bx, sz = (gz + 0.2 + 0.6 * r2(gx + th * 17, gz, 0xab)) * ev - bz, q = rf.F;
    const du = (sx - q.cx) * q.ux + (sz - q.cz) * q.uz, dv = (sx - q.cx) * q.vx + (sz - q.cz) * q.vz; if (Math.abs(du) > q.hu || Math.abs(dv) > q.hv) return; }
  const F = rf.F, nb = F.hv > 3.2 ? 3 : 2, w = d.val(s.w ?? 0.8), p = 0.38, W = nb * w + (nb + 1) * p; if (W > 2 * F.hv - 0.4) return;
  const X = ctx(d), pal = s.pal !== undefined ? d.val(s.pal) : 0, u0 = -(F.hu - 0.9), yb = Math.min(G.roofY(rf, u0, -W / 2), G.roofY(rf, u0, W / 2)) - 0.15, yR = G.roofY(rf, u0, 0);
  const a = F.P(u0, -W / 2, 0), b = F.P(u0, W / 2, 0), e = { ax: a[0], az: a[2], bx: b[0], bz: b[2], L: W, ux: F.vx, uz: F.vz, nx: F.vz, nz: -F.vx };
  const top = velaWall(X, e, W / 2, yb, nb, { w, p, t: 0.48, h: 1.5, base: yR - yb + 0.25, wallI: wallOf(X, pal), trimI: pl(X, pal), iR: roofInfo(d.at.roofTone ?? 'tile', X.sd) });
  d.height = Math.max(d.height ?? 0, top); d.roofUsed = -1;
}

// ---------------------------------------------------------------- a cathedral's front
/** a gable as a slab on wall e: a triangle c0..c1 at y rising `rise`, from o0 to o1 out of the wall (its faces in the wall's facade coordinates, its two slopes a flat coping) */
function gableSlab(X, e, c0, c1, y, rise, o0, o1, info, cope) {
  const m = (c0 + c1) / 2, U = (c, yy) => X.uv(c, yy), mb = X.mb;
  tri3(mb, E(e, c0, y, o1), E(e, c1, y, o1), E(e, m, y + rise, o1), [e.nx, 0, e.nz], info, U(c0, y), U(c1, y), U(m, y + rise));
  tri3(mb, E(e, c0, y, o0), E(e, c1, y, o0), E(e, m, y + rise, o0), [-e.nx, 0, -e.nz], info, U(c0, y), U(c1, y), U(m, y + rise));
  quad3(mb, E(e, c0, y, o0), E(e, c0, y, o1), E(e, m, y + rise, o1), E(e, m, y + rise, o0), [-e.ux, 1, -e.uz], cope);
  quad3(mb, E(e, c1, y, o0), E(e, c1, y, o1), E(e, m, y + rise, o1), E(e, m, y + rise, o0), [e.ux, 1, e.uz], cope);
}
/**
 * A cathedral's front (Siena's Duomo): a screen wider and taller than the nave standing out from its front wall, three portals with deep surrounds under gables (wimpergs), turrets with
 * pinnacles between and at the ends, a gallery of small arches, a great rose window in a square frame, and three gables on top. e: the nave's front wall; rise: its roof's rise. Returns its top.
 * Masses at every level of detail, the carving at lod 0.
 */
function richFront(X, e, H, rise, o) {
  const mb = X.mb, L = e.L, ext = clamp(L * 0.16, 1.2, 4), Dp = 0.9, Hs = H + rise * 0.4, cA = -ext, cB = L + ext, Wd = cB - cA, tw = clamp(Wd * 0.025, 0.5, 1.1), cope = o.trimF;
  const s1 = cA + Wd * 0.3, s2 = cA + Wd * 0.7, gM = Math.min(H * 0.42, (s2 - s1) * 0.62), gS = gM * 0.5;
  const scr = o.screenI;                                                               // the screen in the trim's dressed stone or marble slabs (Siena's front is not striped), its turrets banded like the walls
  boxOn(X, e, cA, cB, -0.4, Dp, 0, Hs, scr);                                          // the screen, with a back where it stands clear of the nave
  gableSlab(X, e, s1 - 0.2, s2 + 0.2, Hs, gM, -0.4, Dp, scr, cope);                  // three gables on top: the middle one over the nave, half ones over the sides
  gableSlab(X, e, cA, s1 + 0.2, Hs, gS, -0.4, Dp, scr, cope); gableSlab(X, e, s2 - 0.2, cB, Hs, gS, -0.4, Dp, scr, cope);
  const turrets = [cA + tw, s1, s2, cB - tw], ph = clamp(H * 0.3, 3, 9);
  for (const c of turrets) boxOn(X, e, c - tw, c + tw, -0.4, Dp + 0.45, 0, Hs + 0.8, o.wallI);
  let top = Hs + gM;
  if (!o.lod0) return top + ph * 0.5;
  for (const c of turrets) { const p = E(e, c, 0, (Dp + 0.05) / 2), Fp = frame(p[0], p[2], e.ux, e.uz); pinnacle(X, Fp, 0, 0, Hs + 0.8, ph * (c === s1 || c === s2 ? 1 : 0.8), cope); }
  { const p = E(e, (s1 + s2) / 2, 0, (Dp - 0.4) / 2), Fp = frame(p[0], p[2], e.ux, e.uz); pinnacle(X, Fp, 0, 0, Hs + gM - 0.3, ph * 0.5, cope); top = Hs + gM + ph * 0.5; }
  const band = (y0, y1, out) => { const A = E(e, cA, 0, Dp), B = E(e, cB, 0, Dp); G.band3(mb, A[0], A[2], B[0], B[2], e.nx, e.nz, out, y0, y1, cope, true); };
  band(Hs - 0.45, Hs, 0.3); band(0, 0.7, 0.14);
  // three portals, the middle one the tallest, each under its wimperg
  const pw = clamp(Wd * 0.12, 1.6, 4.4), pH = clamp(H * 0.36, 3, 10); let yTop = 0;
  for (const [c, k] of [[(s1 + s2) / 2, 1], [(cA + tw * 2 + s1 - tw) / 2, 0.7], [(s2 + tw + cB - tw * 2) / 2, 0.7]]) {
    const w = pw * k, h = pH * k, s = w * 0.26, ys = opening(X, e, c, 0, w, h, { kind: o.kind, s, t: 0.45, z: Dp, info: o.trimI, fill: accent(COL.dark, X.sd) });
    const wb = w + 2 * s + 0.3, yb = ys + riseOf(w + 2 * s, o.kind) - 0.15; gableSlab(X, e, c - wb / 2, c + wb / 2, yb, wb * 0.55, Dp + 0.05, Dp + 0.55, o.trimI, cope); yTop = Math.max(yTop, yb + wb * 0.55);
  }
  // a gallery of small blind arches over the portals, between string courses
  const yg = Math.max(yTop + 0.8, Hs * 0.55), gh = 1.7; band(yg - 0.3, yg, 0.2); band(yg + gh + 0.5, yg + gh + 0.8, 0.2);
  for (let c = cA + 2 * tw + 0.75; c < cB - 2 * tw - 0.5; c += 1.25) if (Math.abs(c - s1) > tw + 0.5 && Math.abs(c - s2) > tw + 0.5) opening(X, e, c, yg + 0.15, 0.62, gh, { kind: 'round', s: 0.09, t: 0.06, z: Dp, info: cope });
  // the great rose in a square frame between the gallery and the top
  const yr0 = yg + gh + 1.0, R = Math.min((s2 - s1) * 0.36, (Hs - yr0 - 0.6) / 2 - 0.5);
  if (R > 0.6) {
    const c = (s1 + s2) / 2, yc = yr0 + 0.5 + R, f = R + 0.45, sqP = (a) => [[c - a, yc - a], [c + a, yc - a], [c + a, yc + a], [c - a, yc + a], [c - a, yc - a]];
    ring(X, e, sqP(f), sqP(f + 0.4), Dp, Dp + 0.22, cope, false, [c, yc]); rose(X, e, c, yc, R, { z: Dp, s: Math.max(0.3, R * 0.1), t: 0.24, info: o.trimI, trim: cope });
  }
  return top;
}

// ---------------------------------------------------------------- the dome family
/** dome profiles as constant tables (no Math.sin: see the header): [x, y, nx, ny] from the springing (x = 1) to the crown (x = 0), seven rows. HALF a half sphere; POINTED two arcs of 1.4 times
 *  the radius centred 0.4 beyond the axis (Brunelleschi's quinto acuto, a little lower), its crown at 1.34 */
const HALF = [[1, 0], [0.96593, 0.25882], [0.86603, 0.5], [0.70711, 0.70711], [0.5, 0.86603], [0.25882, 0.96593], [0, 1]].map(([x, y]) => [x, y, x, y]);
const POINTED = [[1, 0, 1, 0], [0.96821, 0.29664, 0.97729, 0.21189], [0.87429, 0.57982, 0.91021, 0.41416], [0.7225, 0.83666, 0.80178, 0.59761], [0.51973, 1.05551, 0.65695, 0.75393], [0.2752, 1.22642, 0.48228, 0.87602], [0, 1.34164, 0.28571, 0.95831]];
/** a dome's shape: its profile and how much it is lifted (raised: a tall half dome, the Koepelkerk's; saucer: a low one, a Cycladic chapel's or a Byzantine church's) */
const PROFILE = { half: [HALF, 1], raised: [HALF, 1.28], saucer: [HALF, 0.62], pointed: [POINTED, 1] };
/** n directions round the axis (6, 8, 12 or 16) from the constant tables, counter-clockwise from +u; a regular polygon of them */
const dirsOf = (n) => (n === 6 ? C12.filter((_, i) => i % 2 === 0) : n === 8 ? C16.filter((_, i) => i % 2 === 0) : n === 12 ? C12 : C16);
const polyPts = (n, R) => dirsOf(n).map(([c, s]) => [c * R, s * R]);
/** the info of a dome's covering */
function domeInfo(mat, sd, X) {
  switch (mat) {
    case 'copper': return G.inf(KIND.roof, 10, sd); case 'verdigris': return G.inf(KIND.roof, 11, sd); case 'lead': return G.inf(KIND.roof, 5, sd);
    case 'red': return G.inf(KIND.roof, 12, sd); case 'blue': return G.inf(KIND.roof, 13, sd); case 'white': return whiteOf(X); default: return roofInfo(mat === 'tile' ? 'terracotta' : mat, sd);
  }
}
/** a quad with its own vertex normals (a smooth surface); each triangle wound to face the way its normals point */
function quadS(mb, P, N, info) {
  const v = P.map((p, i) => mb.v(p[0], p[1], p[2], N[i][0], N[i][1], N[i][2], 0, 0, info[0], info[1], info[2], info[3]));
  const t = (a, b, c) => {
    const A = P[a], B = P[b], C = P[c], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) < 1e-9) return; if (nx * (N[a][0] + N[b][0] + N[c][0]) + ny * (N[a][1] + N[b][1] + N[c][1]) + nz * (N[a][2] + N[b][2] + N[c][2]) < 0) mb.tri(v[a], v[c], v[b]); else mb.tri(v[a], v[b], v[c]);
  };
  t(0, 1, 2); t(0, 2, 3);
}
/** a frame's (u, y, v) direction in the world */
const W3 = (F, nu, ny, nv) => [F.ux * nu + F.vx * nv, ny, F.uz * nu + F.vz * nv];
/**
 * A dome's shell on frame F: n sides (6 or 8: a cloister vault of flat facets; 12 or 16: round and smooth), radius R springing at y, from the profile's first row up to row k1 (6 closes the
 * crown, 5 leaves the eye a lantern stands on). Returns the top ring { r, y }.
 */
function shell(X, F, n, R, y, shape, info, k1 = 6) {
  const [prof, rk] = PROFILE[shape] ?? PROFILE.half, D = dirsOf(n), mb = X.mb, smooth = n > 8;
  const at = (k, j) => { const [x, h] = prof[k], [c, s] = D[j % n]; return F.P(c * x * R, s * x * R, y + h * R * rk); };
  const nrm = (k, j) => { const [, , nx, ny] = prof[k], [c, s] = D[j % n], q = ny / rk, L = Math.hypot(nx, q) || 1; return W3(F, (c * nx) / L, q / L, (s * nx) / L); };
  for (let k = 0; k < k1; k++) for (let j = 0; j < n; j++) {
    const A = at(k, j), B = at(k, j + 1), C = at(k + 1, j + 1), Dd = at(k + 1, j);
    if (smooth) quadS(mb, [A, B, C, Dd], [nrm(k, j), nrm(k, j + 1), nrm(k + 1, j + 1), nrm(k + 1, j)], info);
    else { const [c0, s0] = D[j], [c1, s1] = D[(j + 1) % n]; quad3(mb, A, B, C, Dd, W3(F, c0 + c1, 0.8, s0 + s1), info); }
  }
  return { r: prof[k1][0] * R, y: y + prof[k1][1] * R * rk };
}
/** ribs standing out of a shell along `count` meridians (its corners on a faceted dome) up to row k1 */
function domeRibs(X, F, n, R, y, shape, count, info, k1) {
  const [prof, rk] = PROFILE[shape] ?? PROFILE.half, D = dirsOf(n), step = Math.max(1, Math.round(n / count)), w = clamp(R * 0.025, 0.1, 0.32), out = clamp(R * 0.012, 0.07, 0.16), mb = X.mb;
  for (let j = 0; j < n; j += step) {
    const [c, s] = D[j], P = (k, side, o) => { const [x, h, nx, ny] = prof[k], q = ny / rk, L = Math.hypot(nx, q) || 1; return F.P(c * (x * R + (o * nx) / L) - s * side, s * (x * R + (o * nx) / L) + c * side, y + h * R * rk + (o * q) / L); };
    for (let k = 0; k < k1; k++) {
      quad3(mb, P(k, -w, out), P(k, w, out), P(k + 1, w, out), P(k + 1, -w, out), W3(F, c * prof[k][2], prof[k][3], s * prof[k][2]), info);
      quad3(mb, P(k, -w, 0), P(k, -w, out), P(k + 1, -w, out), P(k + 1, -w, 0), W3(F, s, 0, -c), info); quad3(mb, P(k, w, 0), P(k, w, out), P(k + 1, w, out), P(k + 1, w, 0), W3(F, -s, 0, c), info);
    }
  }
}
/** a drum: n walls of radius R from y up h, a base and a cornice band, a window on each face (every other face of 16); returns its top */
function drum(X, F, n, R, y, h, o) {
  const es = edgesOf(F, polyPts(n, R)); masonry(X, es, y, y + h, o.pal);
  if (X.d.lod < 1) for (const e of es) {
    G.band3(X.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.18, y + h - 0.4, y + h, o.trimF); G.band3(X.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.1, y, y + 0.35, o.trimF);
    if (o.windows && (n < 16 || e.i % 2 === 0) && h > 1.4) opening(X, e, e.L / 2, y + h * 0.24, Math.min(e.L * 0.42, h * 0.3), h * 0.5, { kind: o.kind, s: 0.12, t: 0.07, info: o.trimI, sill: o.trimF });
  }
  return y + h;
}
/** a cross on a spike at (u, v) of F from y, s its size */
function cross(X, F, y, s, info) { const p = F.P(0, 0, 0); G.obox(X.mb, p[0], p[2], F.ux, F.uz, 0.05 * s, 0.05 * s, y, y + 1.5 * s, info); G.obox(X.mb, p[0], p[2], F.ux, F.uz, 0.32 * s, 0.05 * s, y + 0.95 * s, y + 1.07 * s, info); return y + 1.5 * s; }
/** a lantern on a dome's eye of radius r at y: a collar, eight walls with an arched opening each, a cornice, its own little cupola, a ball and a cross; returns its top */
function lantern(X, F, r, y, o) {
  const mb = X.mb, rl = r * 0.9, hl = Math.max(1.0, r * 1.35), y0 = y + 0.3, es = edgesOf(F, polyPts(8, rl));
  for (const e of edgesOf(F, polyPts(16, r * 1.08))) mb.wall(e.ax, e.az, e.bx, e.bz, y - 0.3, y0, 0, 0, X.fh, o.trimF);
  mb.cap(ringOf(F, polyPts(16, r * 1.08)).p, y0, o.trimF);
  for (const e of es) mb.wall(e.ax, e.az, e.bx, e.bz, y0, y0 + hl, e.L / X.bw, 0, X.fh, o.trimI);
  if (X.d.lod < 1) for (const e of es) opening(X, e, e.L / 2, y0 + hl * 0.14, e.L * 0.5, hl * 0.66, { kind: 'round', s: 0.07, t: 0.05, info: o.trimF });
  const corn = ringOf(F, polyPts(8, rl + 0.18)).p; mb.cap(corn, y0 + hl + 0.16, o.trimF); G.capDown(mb, corn, y0 + hl, o.trimF); for (const e of edgesOf(F, polyPts(8, rl + 0.18))) mb.wall(e.ax, e.az, e.bx, e.bz, y0 + hl, y0 + hl + 0.16, 0, 0, X.fh, o.trimF);
  const cu = shell(X, F, 8, rl, y0 + hl + 0.16, 'half', o.info, 6), rb = Math.max(0.16, rl * 0.16), b0 = cu.y - 0.05;
  shell(X, F, 8, rb, b0, 'raised', o.gold, 6);                                       // a knob (gilt on a metal dome)
  return cross(X, F, b0 + rb * 1.2, Math.max(0.6, rl * 0.45), X.dark);
}
/**
 * The dome family's parts, for the dome op and a cathedral's crossing: a drum (n faces, radius R, from y up h, windows), a ledge, the shell (shape, its covering mat), ribs, a lantern or a cross.
 * o: { n, R, y, h, shape, ribs, lantern, mat, pal, trimI, trimF, kind, windows, cross }. Returns the top.
 */
function buildDome(X, F, o) {
  const mb = X.mb, lod0 = X.d.lod < 1, info = domeInfo(o.mat, X.sd, X), metal = o.mat === 'copper' || o.mat === 'verdigris' || o.mat === 'lead';
  let y = o.y; if (o.h > 0) y = drum(X, F, o.n, o.R, y, o.h, o);
  const lp = polyPts(o.n, o.R + 0.28), ledge = ringOf(F, lp).p; G.capDown(mb, ledge, y, o.trimF); mb.cap(ledge, y + 0.18, o.trimF); for (const e of edgesOf(F, lp)) mb.wall(e.ax, e.az, e.bx, e.bz, y, y + 0.18, 0, 0, X.fh, o.trimF);
  const ys = y + 0.18, k1 = o.lantern ? 5 : 6, sh = shell(X, F, o.n, o.R, ys, o.shape, info, k1);
  if (o.ribs > 0 && lod0) domeRibs(X, F, o.n, o.R, ys, o.shape, o.ribs, metal ? info : o.trimF, k1);
  if (o.lantern) return lantern(X, F, sh.r, sh.y, { trimI: o.trimI, trimF: o.trimF, info, gold: metal ? accent(COL.yellow, X.sd) : info });
  return o.cross && lod0 ? cross(X, F, sh.y - 0.05, Math.max(0.7, o.R * 0.12), X.dark) : sh.y;
}
const DEF_D = { plan: 'round', dome: 'raised', ribs: 16, lantern: 1, domeMat: 'copper', mat: 'slate', trim: 6, arches: 'round', banded: 0, bellcote: 1 };
/**
 * The grammar op: a domed building on the footprint. plan round (a 16-sided body, the Koepelkerk) or octagon (a baptistery): the body with two rows of arched windows and a door, a ring roof from
 * its eaves up to a drum, the dome on the drum. plan square (a Cycladic chapel): a whitewashed box under a flat roof with a soft parapet, a painted door, small windows, a bell gable on the
 * front, the dome on a short drum over the middle.
 */
export function dome(d, s) {
  const K = knobs(d, s, DEF_D), F = frameOf(d.poly), X = ctx(d), mb = X.mb, lod0 = d.lod < 1, pal = s.pal !== undefined ? d.val(s.pal) : d.at.palette, trim = Math.round(K.trim); X.banded = !!K.banded;
  const H = s.h !== undefined ? d.val(s.h) : Math.max(3, d.at.floors * d.at.floorH), wallI = wallOf(X, pal), kind = K.arches === 'pointed' ? 'pointed' : 'round', iR = K.mat === 'slate' ? G.inf(KIND.roof, 2, X.sd) : roofInfo(K.mat === 'tile' && d.at.roofTone ? d.at.roofTone : K.mat, X.sd);
  const parts ={ shape: K.dome, ribs: K.ribs, lantern: K.lantern, mat: K.domeMat, pal, kind, windows: 1, cross: 1 };
  let top, poly;
  if (K.plan === 'square') {
    const hu = F.hu, hv = F.hv, pts = rectPts(-hu, hu, -hv, hv), es = edgesOf(F, pts), flat = pl(X, pal), paint = G.inf(KIND.mat, K.domeMat === 'red' ? ARCH.limeRed : ARCH.limeBlue, X.sd), tI = pal === 7 ? flat : trimOf(X, trim), tF = pal === 7 ? flat : pl(X, trim);
    poly = ringOf(F, pts); masonry(X, es, 0, H, pal); mb.cap(poly.p, H, flat);
    for (const e of es) G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.07, H - 0.2, H + 0.16, flat, true);      // the soft parapet of lime
    const R = Math.min(hu, hv) * 0.62; top = buildDome(X, F, { ...parts, n: 16, R, y: H + 0.16, h: R * 0.4, trimI: tI, trimF: tF });
    if (lod0) {
      const ef = es[3]; opening(X, ef, ef.L / 2, 0, Math.min(1.1, ef.L * 0.3), Math.min(2.2, H * 0.62), { kind: 'square', s: 0.14, t: 0.05, info: tF, fill: paint });
      for (const e of [es[0], es[2]]) opening(X, e, e.L / 2, H * 0.42, 0.5, 0.85, { kind: 'round', s: 0.08, t: 0.04, info: tF, fill: paint });
      if (K.bellcote) top = Math.max(top, bellGable(X, ef, ef.L * 0.78, H - 0.3, H + 1.9, 1, wallI, tI, flat));
    }
  } else {
    const n = K.plan === 'octagon' ? 8 : 16, Rb = Math.min(F.hu, F.hv), pts = polyPts(n, Rb), es = edgesOf(F, pts), trimI = trimOf(X, trim), trimF = pl(X, trim), D = dirsOf(n);
    poly = ringOf(F, pts); masonry(X, es, 0, H, pal);
    const Rd = Rb * 0.62, ov = 0.45, rr = Math.max(0.8, (Rb - Rd) * 0.42);
    for (let j = 0; j < n; j++) { const [c0, s0] = D[j], [c1, s1] = D[(j + 1) % n]; quad3(mb, F.P(c0 * (Rb + ov), s0 * (Rb + ov), H - 0.1), F.P(c1 * (Rb + ov), s1 * (Rb + ov), H - 0.1), F.P(c1 * Rd, s1 * Rd, H + rr), F.P(c0 * Rd, s0 * Rd, H + rr), W3(F, c0 + c1, 1.5, s0 + s1), iR); }
    G.capDown(mb, ringOf(F, polyPts(n, Rb + ov)).p, H - 0.1, pl(X, 5)); masonry(X, edgesOf(F, polyPts(n, Rd)), H - 0.1, H + rr, pal);
    top = buildDome(X, F, { ...parts, n, R: Rd, y: H + rr, h: Rd * 0.42, trimI, trimF });
    if (lod0) {
      for (const e of es) {
        G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.12, 0, 0.9, trimF); G.band3(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.2, H - 0.5, H - 0.1, trimF);
        const door = e.i === n / 2; if (n === 16 && e.i % 2 === 1) continue;
        const w = Math.min(e.L * 0.42, 1.8);
        if (door) opening(X, e, e.L / 2, 0, Math.min(e.L * 0.5, 2.2), Math.min(H * 0.4, 4), { kind, s: 0.4, t: 0.16, info: trimI, fill: accent(COL.dark, X.sd) });
        else opening(X, e, e.L / 2, H * 0.12, w, H * 0.36, { kind, s: 0.2, t: 0.1, info: trimI, sill: trimF });
        opening(X, e, e.L / 2, H * 0.6, w, H * 0.24, { kind, s: 0.2, t: 0.1, info: trimI, sill: trimF });
      }
    }
  }
  if (d.pending) d.ledge(); d.prism = { poly, y0: 0, y1: H }; d.top = { poly, y: H }; d.y = H; d.height = Math.max(d.height ?? 0, top); d.rf = null; if (!d.first) d.first = poly;
}

export const LANDMARK_OPS = { campanile, church, dome, bellgable };
/* the parts the landmarks are built from, for the other building types made the same way */
export const LM = { frame, frameOf, frontEdge, edgesOf, rectPts, ringOf, E, ctx, wallOf, trimOf, pl, tri3, quad3, masonry, boxOn, panel, ring, opening, lights, gableSlab, corbels, riseOf, outlineAt };
/** the landmark types every style has (the building recipe's dial landmark picks one). A cathedral is the church op with its cathedral knobs (Siena's Duomo) */
export const LANDMARK_RULES = {
  'lm.church': [{ op: 'church' }], 'lm.campanile': [{ op: 'campanile' }], 'lm.dome': [{ op: 'dome' }],
  'lm.cathedral': [{ op: 'church', plan: 'cross', tower: 'cross', dome: 'raised', front: 'rich', banded: 1, top: 'spire', belfry: 6, lights: 6, arches: 'round', rose: 1, trim: 7, domeMat: 'lead', lantern: 1, ribs: 12, towerH: 2.4, buttresses: 0 }],
};
