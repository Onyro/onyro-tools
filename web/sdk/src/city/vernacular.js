// Vernacular building types of the grammar. Built like the landmarks (landmarks.js: masonry walls with no house windows, the opening with its surround, mullioned lights, boxes on walls, gables) and the kit (detail.js: plank doors), never a new shader. barn a Yorkshire Dales field barn (reference/dales): rubble walls of the facade's blank stone, rows of through-stones standing out of them, dressed quoins, a stone-slate roof with flush verges, gable copings on kneelers and stone ridge, a byre door with a stone surround, a forking hole under the eave with a plank shutter, slit vents, and (knobs) an arched cart door with voussoirs and an outshut (a lean-to along the back) farmhouse a Dales farmhouse: two storeys of the same stone, mullioned windows in stone surrounds, a door in a heavy surround, stone chimney stacks on the gables, the same roof; with attached 1 a laithe house (the barn under the same roof at one end: its cart door, forking hole and through-stones) cottages a terrace of Dales stone cottages along a lane: each its own width, height, door, windows and porch, stacks on the party walls, front gardens behind low walls machiya an Edo-era timber town house of the Nakasendo post towns (reference/japan-village: Tsumago, Magome): two storeys, the upper one standing out over the street on beam ends, a ground floor of posts on a stone plinth with lattice bays (koshi) and sliding doors under a noren, a pent roof between the floors, deep eaves on exposed rafters, a low gable roof of kawara tiles (rows of round tiles, a heavy ridge, end tiles) or of boards weighed down with stones; an upper front of lattice, white plaster in a timber frame, or a balcony; paper lanterns (a chochin at the door, a box lantern on a bracket), a sign board Knobs come from the rule step and are overridden by the building recipe's vernacular dials (at.vn, sdk/src/recipes/building.js; 'style' and -1 leave the step's own). Masses at every level of detail, openings, stones and timber at lod 0 only. No Math.sin or Math.cos here: the endless city's chunks must hash the same on every machine.
import * as G from './parts.js';
import { KIND } from './mesh.js';
import { obb } from './geom.js';
import { r2 } from './rng.js';
import { LM } from './landmarks.js';
import { kitOn, doorFit, windowFit } from './detail.js';
const { COL, plain, accent, inf } = G;
const { frame, frontEdge, edgesOf, rectPts, E, ctx, wallOf, trimOf, tri3, boxOn, panel, opening, lights, outlineAt } = LM;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const R = (d, k, salt) => r2(d.at.lotId, k, salt);
const ROOF_STYLE = { tile: 1, slate: 2, terracotta: 3, timber: 4, zinc: 5, straw: 6, green: 7, kawara: 14, 'stone-slate': 15, coppi: 16 };

// ---------------------------------------------------------------- knobs, frames, small parts
/** the step's knobs with their defaults; a vernacular dial of the building recipe (at.vn) other than 'style' / -1 wins */
function knobs(d, s, defs) { const vn = d.at.vn ?? {}, o = {}; for (const k in defs) { const dl = vn[k]; o[k] = dl !== undefined && dl !== 'style' && dl !== -1 ? dl : s[k] !== undefined ? d.val(s[k]) : defs[k]; } return o; }
/** the footprint's frame with u along its long side (or along the street front: alongFront) and v pointing at the street; hu, hv its half sizes */
function streetFrame(poly, alongFront = false) {
  const ob = obb(poly.p), fe = frontEdge(poly), long = ob.hu >= ob.hv;
  let ux = long ? ob.ux : ob.vx, uz = long ? ob.uz : ob.vz;
  if (alongFront && fe) { ux = fe.nz; uz = -fe.nx; }
  else if (fe && -uz * fe.nx + ux * fe.nz < 0) { ux = -ux; uz = -uz; }                       // v (u turned left) toward the street
  if (alongFront && !fe && (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uz < 0))) { ux = -ux; uz = -uz; }
  const F = frame(ob.cx, ob.cz, ux, uz), p = poly.p; let hu = 0, hv = 0;
  for (let i = 0; i < p.length; i += 2) { const dx = p[i] - ob.cx, dz = p[i + 1] - ob.cz; hu = Math.max(hu, Math.abs(dx * F.ux + dz * F.uz)); hv = Math.max(hv, Math.abs(dx * F.vx + dz * F.vz)); }
  F.hu = hu; F.hv = hv; return F;
}
const sub = (F, u, v, hu, hv) => { const c = F.P(u, v, 0), S = frame(c[0], c[2], F.ux, F.uz); S.hu = hu; S.hv = hv; return S; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const UP = [0, 1, 0];
/** a beam from A to B (3D points), w wide and h deep, its depth turned toward `up` square to the beam: a rafter, a coping, a rib of round tiles, a lattice bar */
function beam(mb, A, B, w, h, info, up = UP) {
  const t = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(t[0], t[1], t[2]); if (L < 1e-4) return; t[0] /= L; t[1] /= L; t[2] /= L;
  let s = cross(up, t), sl = Math.hypot(s[0], s[1], s[2]); if (sl < 1e-4) { s = cross([1, 0, 0], t); sl = Math.hypot(s[0], s[1], s[2]); } s = s.map((x) => x / sl);
  const n = cross(t, s), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (P, a, b) => [P[0] + s[0] * a * w / 2 + n[0] * b * h / 2, P[1] + s[1] * a * w / 2 + n[1] * b * h / 2, P[2] + s[2] * a * w / 2 + n[2] * b * h / 2];
  const a = C.map(([p, q]) => at(A, p, q)), b = C.map(([p, q]) => at(B, p, q));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, cn = [(C[i][0] + C[j][0]) / 2, (C[i][1] + C[j][1]) / 2]; G.quad(mb, [a[i], a[j], b[j], b[i]], [s[0] * cn[0] + n[0] * cn[1], s[1] * cn[0] + n[1] * cn[1], s[2] * cn[0] + n[2] * cn[1]], info); }
  G.quad(mb, a, [-t[0], -t[1], -t[2]], info); G.quad(mb, b, t, info);
}
/** a flat wall of one colour along edge e (timber boards, plaster), y0..y1, `out` metres in front of the edge */
function flatWall(mb, e, y0, y1, info, out = 0, c0 = 0, c1 = e.L) { G.quad(mb, [E(e, c0, y0, out), E(e, c1, y0, out), E(e, c1, y1, out), E(e, c0, y1, out)], [e.nx, 0, e.nz], info); }
/** stone walls along edges, y0..y1: the facade's blank masonry of the palette, a storey up in its coordinates so no ground-floor plinth band runs round a barn, and RUBBLE bays along, which
 *  tells the facade shader to lay coursed rubble (sdk/src/city/facade.js rubW) instead of its blocks; trim and quoins keep small coordinates and stay dressed stone */
export const RUBBLE = 512;
function stoneWalls(X, edges, y0, y1, info) { const mb = X.mb; for (const e of edges) { const k0 = mb.nv; mb.wall(e.ax, e.az, e.bx, e.bz, y0, y1, e.L / X.bw, RUBBLE, X.fh, info); for (let k = k0; k < mb.nv; k++) mb.fuv[k * 2 + 1] += 1; } }
/* a barn's bare timber: the weathered grey-brown boards of the machiya's lattice */
const oldWood = (X) => inf(KIND.roof, 4, X.sd, 255);
const uvS = (X) => (c, y) => [c / X.bw + RUBBLE, y / X.fh + 1];
/** the roof surface's info: a roof material of the building recipe's dial (at.vn.mat), else the type's own (slate: the Library's slate stack, roof style 2) */
const roofOf = (d, own) => { const m = d.at.vn?.mat, name = m && m !== 'style' ? m : own; return inf(KIND.roof, ROOF_STYLE[name] ?? 2, d.at.seed8); };

// ---------------------------------------------------------------- stone: quoins, through-stones, copings, kneelers
/*
 * a stone box's colour from one stone of the rubble:
 * every vertex since k0 takes the coursed rubble's coordinates at (u, v), so each stone is one stone's tone of the wall, no two alike
 */
function stoneTone(mb, k0, u, v) { tone(mb, k0, mb.nv, u, v); }
/** the same on the vertices k0..k1 only (a chimney's shaft, not its cap and pots) */
function tone(mb, k0, k1, u, v) { for (let k = k0; k < Math.min(k1, mb.nv); k++) { mb.fuv[k * 2] = RUBBLE + u; mb.fuv[k * 2 + 1] = 1 + v; } }
/** dressed quoins at the four corners of a rectangle of frame F (u0..u1, v0..v1), courses 0.44 m from y0 to y1, long and short legs in turn, 3 cm proud (a plain box reads as the facade's dressed stone) */
function quoins(X, F, u0, u1, v0, v1, y0, y1, info, ends = [-1, 1]) {      // ends: the ends of u that take them (a cottage in a row: only where it stands clear of its neighbour)
  const n = Math.floor((y1 - y0) / 0.44);
  for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (ends.includes(su)) for (let k = 0; k < n; k++) {
    const long = (k + (su * sv > 0 ? 0 : 1)) % 2 === 0, lu = long ? 0.56 : 0.3, lv = long ? 0.3 : 0.56, uc = su < 0 ? u0 : u1, vc = sv < 0 ? v0 : v1;
    const ua = uc - su * lu, ub = uc + su * 0.018, va = vc - sv * lv, vb = vc + sv * 0.018, p = F.P((ua + ub) / 2, (va + vb) / 2, 0);
    const k0 = X.mb.nv; G.obox(X.mb, p[0], p[2], F.ux, F.uz, Math.abs(ub - ua) / 2, Math.abs(vb - va) / 2, y0 + k * 0.44, y0 + k * 0.44 + 0.42, info); stoneTone(X.mb, k0, 0.37 * k + 2.1 * (su + 2) + 0.55 * sv, 0.29 * k + 0.13 * sv);
  }
}
/** rows of through-stones (the long stones that tie a dry-built wall's two faces, their ends standing out of it): rows at the heights ys, about a metre apart, kept off the corners and the openings */
function throughStones(X, d, edges, ys, holes, info, salt) {
  edges.forEach((e, ei) => {
    const n = Math.floor((e.L - 0.9) / 0.95); if (n < 1) return;
    ys.forEach((y, yi) => { for (let k = 0; k <= n; k++) {
      const c = 0.45 + (k * (e.L - 0.9)) / n + (R(d, salt + ei * 97 + yi * 31 + k, 0xd1) - 0.5) * 0.3, yy = y + (R(d, salt + ei * 97 + yi * 31 + k, 0xd2) - 0.5) * 0.12;
      if (c < 0.4 || c > e.L - 0.4 || holes.some((h) => h.e === e && c > h.c0 - 0.25 && c < h.c1 + 0.25 && yy > h.y0 - 0.25 && yy < h.y1 + 0.25)) continue;
      const w = 0.13 + R(d, salt + ei * 97 + yi * 31 + k, 0xd3) * 0.1; boxOn(X, e, c - w, c + w, 0, 0.12 + R(d, salt + k, 0xd4) * 0.08, yy - 0.055, yy + 0.06, info);
    } });
  });
}
/** a stone-slate roof's gable ends: a coping of flat stones up each verge, standing over the slates, on a kneeler at its foot; and a stone ridge (Dales barns have no bargeboards) */
function stoneGables(X, F, y, rise, ov, info, ends = [-1, 1]) {      // ends: the gables that take a coping (a cottage's party wall under a taller neighbour has none)
  const mb = X.mb, top = y + rise, k = rise / F.hv;
  for (const su of ends) {
    const u = su * (F.hu - 0.12);
    for (const sv of [-1, 1]) {
      beam(mb, F.P(u, sv * (F.hv + ov * 0.6), y - k * ov * 0.6 + 0.16), F.P(u, 0, top + 0.16), 0.46, 0.18, info);
      const p = F.P(su * (F.hu - 0.2), sv * (F.hv - 0.05), 0); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.3, 0.3, y - 0.42, y + 0.2, info);
    }
  }
  beam(mb, F.P(-F.hu, 0, top + 0.07), F.P(F.hu, 0, top + 0.07), 0.38, 0.16, info);
}
/** a plank shutter or door leaf over an opening at c (bottom y0, w x h) on edge e: boards with two ledges and a dark gap round it */
function planks(X, e, c, y0, w, h, info, z = 0.02) {
  panel(X, e, [[c - w / 2, y0], [c + w / 2, y0], [c + w / 2, y0 + h], [c - w / 2, y0 + h]], z + 0.03, info, false);
  for (const f of [0.22, 0.78]) boxOn(X, e, c - w / 2 + 0.05, c + w / 2 - 0.05, z + 0.03, z + 0.06, y0 + h * f - 0.06, y0 + h * f + 0.06, info);
}
/** a cart door: a wide opening under a segmental arch of voussoirs, two plank leaves up to the springing and the head boarded over (the kit's door, or boards when the kit is off) */
function cartDoor(X, d, e, c, w, h, trimI, wood, k) {
  const rk = 0.42, ys = opening(X, e, c, 0, w, h, { kind: 'round', rk, s: 0.3, t: 0.06, info: trimI, fill: X.dark });
  panel(X, e, outlineAt(c, ys, ys, w - 0.08, 'round', rk), 0.07, wood, false);
  if (!doorFit(d, e, c, 0, w - 0.06, ys - 0.02, COL.dark, { k, roles: { frame: wood, accent: wood, accent2: wood }, params: { style: 'plank', arch: 0, surround: 0.02, step: 0, handle: 0, fanlight: 0 } })) planks(X, e, c, 0, w - 0.06, ys - 0.02, wood);
  return ys;
}
/** the stone body of a gabled range: walls, gable triangles, the roof (and at lod 0 its copings and kneelers). Returns the roof's rise */
function stoneRange(X, d, F, H, pitch, ov, wallI, roofI, trimI) {
  const mb = X.mb, rise = Math.min(F.hv * pitch, 6), uv = uvS(X), edges = edgesOf(F, rectPts(-F.hu, F.hu, -F.hv, F.hv));
  stoneWalls(X, edges, 0, H, wallI);
  G.gable(mb, F, H, rise, ov, roofI, null);
  for (const sg of [-1, 1]) tri3(mb, F.P(sg * F.hu, -F.hv, H), F.P(sg * F.hu, F.hv, H), F.P(sg * F.hu, 0, H + rise), [sg * F.ux, 0, sg * F.uz], wallI, uv(0, H), uv(2 * F.hv, H), uv(F.hv, H + rise));
  if (d.lod < 1) stoneGables(X, F, H, rise, ov, trimI);
  return { rise, edges };
}

// ---------------------------------------------------------------- the field barn
const DEF_B = { throughs: 2, cart: 0, outshut: 0, byre: 1, forking: 1, vents: 1, pitch: 0.62, quoins: 1, trim: 6, mat: 'stone-slate', windows: 0 };      // byre 3 and up, forking 2, windows 1: a shippon (a row of byre doors, a pitching hole over each, small windows between)
export function barn(d, s) {
  const K = knobs(d, s, DEF_B), X = ctx(d), mb = X.mb, at = d.at, lod0 = d.lod < 1, pal = s.pal !== undefined ? d.val(s.pal) : at.palette;
  const F = streetFrame(d.poly), H = s.h !== undefined ? d.val(s.h) : Math.max(2.6, at.floors * at.floorH);
  if (s.maxLen !== undefined) { F.hu = Math.min(F.hu, d.val(s.maxLen) / 2); F.hv = Math.min(F.hv, Math.max(2.6, F.hu * 0.62)); }      // in a field or a farm's lot: a barn's own size, not the plot's
  const hu = F.hu, hv = F.hv, wallI = wallOf(X, pal), trimI = trimOf(X, K.trim), roofI = roofOf(d, K.mat), wood = oldWood(X);
  const vo = K.outshut && 2 * hv > 5 ? clamp(hv * 0.7, 1.6, 2.6) : 0, Fm = sub(F, 0, vo / 2, hu, hv - vo / 2);
  const { rise, edges } = stoneRange(X, d, Fm, H, K.pitch, 0.18, wallI, roofI, trimI);
  let top = H + rise, oEdges = [];
  if (vo) {                                                                          // the outshut: a lean-to along the back under its own lower roof, its high side against the barn
    const Ho = Math.max(2.1, H * 0.55), Fs = sub(F, 0, -hv + vo / 2 + 0.15, hu - 0.02, vo / 2 + 0.15), rs = Math.min(Fs.hv * 2 * 0.42, H - Ho - 0.15), uv = uvS(X);
    oEdges = edgesOf(Fs, rectPts(-Fs.hu, Fs.hu, -Fs.hv, Fs.hv)).filter((e) => e.i !== 2);
    stoneWalls(X, oEdges, 0, Ho, wallI); G.shed(mb, Fs, Ho, rs, 0.15, roofI, null);
    for (const sg of [-1, 1]) tri3(mb, Fs.P(sg * Fs.hu, -Fs.hv, Ho), Fs.P(sg * Fs.hu, Fs.hv, Ho), Fs.P(sg * Fs.hu, Fs.hv, Ho + rs), [sg * Fs.ux, 0, sg * Fs.uz], wallI, uv(0, Ho), uv(2 * Fs.hv, Ho), uv(2 * Fs.hv, Ho + rs));
  }
  if (lod0) {
    const front = edges[2], back = edges[0], holes = [], L = front.L, dark = X.dark, so = { kind: 'square', s: 0.2, t: 0.05, info: trimI, fill: dark };
    const door = (e, c, w, h, arch) => {                                             // an opening with its stone surround and a plank door (the kit's, or boards when the kit is off)
      if (arch) cartDoor(X, d, e, c, w, h, trimI, wood, e.i * 16 + Math.round(c));
      else {
        opening(X, e, c, 0, w, h, so); const col = [COL.dark, COL.green, COL.dark, COL.dark][Math.floor(R(d, e.i * 7 + Math.round(c), 0xb5) * 4)];
        if (!doorFit(d, e, c, 0, w - 0.06, h - 0.04, col, { k: e.i * 16 + Math.round(c), roles: col === COL.green ? undefined : { frame: wood, accent: wood, accent2: wood }, params: { style: 'plank', arch: 0, surround: 0.02, step: 0, handle: 0, fanlight: 0 } })) planks(X, e, c, 0, w - 0.06, h - 0.04, wood);
      }
      holes.push({ e, c0: c - w / 2 - 0.3, c1: c + w / 2 + 0.3, y0: 0, y1: h + 0.4 });
    };
    if (K.cart) door(front, L * 0.5, 2.6, Math.min(3.3, H - 0.5), true);
    const nB = Math.round(K.byre), byres = K.cart ? [L * 0.16] : nB >= 3 ? Array.from({ length: nB }, (_, k) => (L * (k + 0.5)) / nB) : nB > 1 ? [L * 0.25, L * 0.75] : [L * 0.3];
    const hd = Math.min(2.05, H - 1.2); for (const c of byres) door(front, c, 1.1, hd, false);
    if (K.windows) for (let k = 0; k + 1 < byres.length; k++) {                     // small windows between the byre doors, a stone surround and sill (the cows' light)
      const c = (byres[k] + byres[k + 1]) / 2; if (byres[k + 1] - byres[k] < 2.4) continue; opening(X, front, c, 1.0, 0.5, 0.56, { ...so, s: 0.14, sill: trimI }); holes.push({ e: front, c0: c - 0.5, c1: c + 0.5, y0: 0.7, y1: 1.8 });
    }
    const forks = !K.forking ? [] : K.forking > 1 && !K.cart ? (byres.length > 1 ? byres : [L * 0.3, L * 0.7]) : [K.cart ? L * 0.8 : L * 0.62];
    for (const c of forks) {                                                         // the forking hole: hay pitched in from a cart, high under the eave, a plank shutter (on a shippon one over each door)
      const y0 = Math.max(H - 1.3, hd + 0.45); if (y0 + 0.78 > H - 0.08) continue; opening(X, front, c, y0, 0.78, 0.78, { ...so, s: 0.16 }); planks(X, front, c, y0, 0.74, 0.74, wood);
      holes.push({ e: front, c0: c - 0.6, c1: c + 0.6, y0, y1: y0 + 1 });
    }
    if (K.vents) for (const e of [edges[1], edges[3], back]) {                       // slit vents, the barn breathing: two or three to a wall
      const n = e === back ? 3 : 2; for (let k = 0; k < n; k++) { const c = (e.L * (k + 1)) / (n + 1), y0 = H * 0.42 + (k % 2) * 0.35; opening(X, e, c, y0, 0.12, 0.62, { ...so, s: 0.12 }); holes.push({ e, c0: c - 0.25, c1: c + 0.25, y0, y1: y0 + 0.9 }); }
    }
    const ys = K.throughs > 0 ? Array.from({ length: K.throughs }, (_, k) => (H * (k + 1)) / (K.throughs + 1) - 0.1) : [];
    throughStones(X, d, vo ? [front, edges[1], edges[3]] : edges, ys, holes, wallI, 11);
    if (K.quoins) quoins(X, Fm, -Fm.hu, Fm.hu, -Fm.hv, Fm.hv, 0, H, wallI);
  }
  done(d, H, top);
}

// ---------------------------------------------------------------- the farmhouse (and the laithe house: the barn under the same roof)
const DEF_F = { attached: 1, pitch: 0.55, lights: 3, throughs: 1, quoins: 1, trim: 6, mat: 'stone-slate' };
export function farmhouse(d, s) {
  const K = knobs(d, s, DEF_F), X = ctx(d), mb = X.mb, at = d.at, lod0 = d.lod < 1, pal = s.pal !== undefined ? d.val(s.pal) : at.palette;
  const F = streetFrame(d.poly), fh = at.floorH, H = s.h !== undefined ? d.val(s.h) : Math.max(4.6, Math.max(2, at.floors) * fh), hu = F.hu, hv = F.hv;
  const wallI = wallOf(X, pal), trimI = trimOf(X, K.trim), roofI = roofOf(d, K.mat), wood = oldWood(X);
  const Lh = K.attached && 2 * hu > 12 ? clamp(2 * hu * 0.55, 7, 2 * hu - 5.5) : 2 * hu, uB = -hu + Lh;          // the house from -hu to uB, the barn beyond
  const { rise, edges } = stoneRange(X, d, F, H, K.pitch, 0.2, wallI, roofI, trimI), ridge = H + rise;
  // chimney stacks of dressed stone on the ridge: on the house's gable and on its party wall with the barn (both gables with no barn); at every level of detail
  for (const u of Lh < 2 * hu ? [-hu + 0.45, uB - 0.35] : [-hu + 0.45, hu - 0.45]) { const p = F.P(u, 0, 0); G.chimney(mb, p[0], p[2], F.ux, F.uz, 0.72, 0.56, ridge - 0.5, ridge + 0.95, wallI, trimI, 2, X.dark); }
  if (lod0) {
    const front = edges[2], back = edges[0], holes = [], cOf = (u) => hu - u, so = { kind: 'square', s: 0.2, t: 0.08, info: trimI, fill: X.dark, sill: trimI };
    // the house front: a door in a heavy surround in the middle, mullioned windows either side and over it (three over two, or two up and two down on a short house)
    const uc = (-hu + uB) / 2, cd = cOf(uc), wy0 = 0.85, wy1 = fh + 0.55, n = clamp(Math.round(K.lights), 1, 4), Wl = n >= 3 ? 1.65 : n === 2 ? 1.15 : 0.86;      // lights 1: a single sash in a stone surround (the later Dales house, reference/dales-farm Ramps Holme)
    opening(X, front, cd, 0, 1.05, 2.15, { kind: 'square', s: 0.3, t: 0.1, info: trimI, fill: X.dark });
    if (!doorFit(d, front, cd, 0, 1.0, 2.1, [COL.dark, COL.green, COL.dark][Math.floor(R(d, 3, 0xf1) * 3)], { k: 3, params: { style: R(d, 4, 0xf2) < 0.5 ? 'panelled' : 'plank', surround: 0.02, step: 0, fanlight: 0, handle: 1 } })) planks(X, front, cd, 0, 1.0, 2.1, wood);
    holes.push({ e: front, c0: cd - 1, c1: cd + 1, y0: 0, y1: 2.6 });
    const span = Lh / 2 - 1.1;
    for (const sg of [-1, 1]) { const c = cOf(uc + sg * Math.max(1.6, span * 0.6)); lights(X, front, c, wy0, Wl, n === 1 ? 1.3 : 1.05, n, { ...so, cw: 0.12 }); holes.push({ e: front, c0: c - Wl, c1: c + Wl, y0: wy0, y1: wy0 + 1.4 }); }
    for (const t of Lh > 8 ? [-1, 0, 1] : [-1, 1]) { const c = cOf(uc + t * Math.max(1.6, span * 0.6)); lights(X, front, c, wy1, t === 0 && n > 1 ? Wl * 0.7 : Wl, n === 1 ? 1.15 : 0.95, t === 0 ? Math.min(2, n) : n, { ...so, cw: 0.12 }); holes.push({ e: front, c0: c - Wl, c1: c + Wl, y0: wy1, y1: wy1 + 1.3 }); }
    // the back and the house's gable: a few small windows (the back faced the weather)
    for (const [e, cs] of [[back, [Lh * 0.3, Lh * 0.65]], [edges[3], [edges[3].L * 0.5]]]) for (const c of cs) {
      if (c < 0.6 || c > e.L - 0.6) continue; opening(X, e, c, wy1 + 0.1, 0.62, 0.8, so); holes.push({ e, c0: c - 0.6, c1: c + 0.6, y0: wy1, y1: wy1 + 1.2 });
    }
    if (Lh < 2 * hu) {                                                               // the barn end: a cart door, a forking hole, through-stones and quoins of its own
      const cb = cOf((uB + hu) / 2), hc = Math.min(3.3, H - 0.8);
      cartDoor(X, d, front, cb, 2.6, hc, trimI, wood, 9);
      holes.push({ e: front, c0: cb - 1.7, c1: cb + 1.7, y0: 0, y1: hc + 0.5 });
      const cf = cOf(uB + 0.9), yf = H - 1.25; if (cf > cb + 1.9) { opening(X, front, cf, yf, 0.7, 0.7, { ...so, s: 0.16, sill: null }); planks(X, front, cf, yf, 0.66, 0.66, wood); holes.push({ e: front, c0: cf - 0.6, c1: cf + 0.6, y0: yf, y1: yf + 1 }); }
      const ys = Array.from({ length: Math.max(1, K.throughs) }, (_, k) => (H * (k + 1)) / (Math.max(1, K.throughs) + 1));
      const barnEdges = edgesOf(F, rectPts(uB + 0.3, hu, -hv, hv)).filter((e) => e.i !== 3), bf = barnEdges.find((q) => q.i === 2);     // its front runs from +u like the house's: the same distances along it
      throughStones(X, d, barnEdges, ys, holes.filter((h) => h.e === front).map((h) => ({ ...h, e: bf })), wallI, 23);
    }
    if (K.quoins) quoins(X, F, -hu, hu, -hv, hv, 0, H, wallI);
  }
  done(d, H, ridge);
}

// ---------------------------------------------------------------- the farmstead: a farm's buildings round a walled fold yard the farmhouse (its laithe under the same roof, or alone) across the back, a barn down one side, a shippon (the cow house: a low range of byre doors with a pitching hole over each, small windows between) down the other, the yard closed by dry-stone walls with a field gate between stone posts. Every member is the barn or the farmhouse op on its own rectangle of the lot: a better barn is a better farmstead. layout: U (house, barn, shippon), L (no shippon), line (house and barn in one row along the back, the yard walled in front); -1 picks one by the lot's hash.
const DEF_FS = { shippon: 1, fold: 1, layout: -1, attached: -1, lights: -1, gate: 1 };
const LAYOUTS = ['U', 'L', 'line'];
/** a rectangle u0..u1, v0..v1 of frame F as a footprint (counter-clockwise), its street edge the side `front` faces (0 -v, 1 +u, 2 +v, 3 -u): the member's doors face that way */
function rectPoly(F, u0, u1, v0, v1, front) { const p = []; for (const [u, v] of rectPts(u0, u1, v0, v1)) { const q = F.P(u, v, 0); p.push(q[0], q[2]); } return { p, t: [0, 1, 2, 3].map((i) => (i === front ? 1 : 0)) }; }
/** a member op on its own rectangle of the lot: a deriver over the same mesh with a lot hash of its own (no two barns alike); vn: the farmstead's dials it must not take (undefined: the step's own) */
function member(d, op, poly, s, k, vn) {
  const dd = Object.create(d); dd.poly = poly; dd.pending = null; dd.prism = null; dd.top = null; dd.first = null; dd.height = 0;
  dd.at = { ...d.at, lotId: (Math.imul((d.at.lotId | 0) + 1, 31) + k * 977) | 0, vn: { ...(d.at.vn ?? {}), ...vn } }; op(dd, s); return dd;
}
/** a free-standing dry-stone wall from A to B ([u, v] in frame F), h high: both faces the facade's coursed rubble, the ends square, and on top a row of cam stones set on edge (lod 0) or a cope */
function dryWall(X, F, A, B, h, info, salt, flat = false) {      // flat: a cope of flat stones at every level (a village garden wall), not cam stones on edge
  const mb = X.mb, P0 = F.P(A[0], A[1], 0), P1 = F.P(B[0], B[1], 0), dx = P1[0] - P0[0], dz = P1[2] - P0[2], L = Math.hypot(dx, dz); if (L < 0.5) return;
  const tx = dx / L, tz = dz / L, nx = tz, nz = -tx, w = 0.26, a = [P0[0] + nx * w, P0[2] + nz * w], b = [P1[0] + nx * w, P1[2] + nz * w], c = [P1[0] - nx * w, P1[2] - nz * w], q = [P0[0] - nx * w, P0[2] - nz * w];
  for (const [p0, p1] of [[a, b], [c, q]]) { const k0 = mb.nv; mb.wall(p0[0], p0[1], p1[0], p1[1], 0, h, L / X.bw, RUBBLE + (salt % 5) * 2, X.fh, info); for (let k = k0; k < mb.nv; k++) mb.fuv[k * 2 + 1] += 1; }
  for (const [p0, p1, sx, sz] of [[q, a, -tx, -tz], [b, c, tx, tz]]) G.quad(mb, [[p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], h, p1[1]], [p0[0], h, p0[1]]], [sx, 0, sz], info);
  if (X.d.lod >= 1 || flat) { const k0 = mb.nv; G.obox(mb, (P0[0] + P1[0]) / 2, (P0[2] + P1[2]) / 2, tx, tz, L / 2, w + 0.02, h, h + 0.2, info); stoneTone(mb, k0, 0.5, 0.4); return; }
  const n = Math.max(2, Math.floor(L / 0.21));                                       // cam stones: rough slabs on edge, each its own width and height, leaning a little
  for (let k = 0; k < n; k++) { const t = ((k + 0.5) / n) * L, r = r2(salt, k, 0xc5), hh = 0.2 + r * 0.14, x = P0[0] + tx * t, z = P0[2] + tz * t; const k0 = mb.nv; G.obox(mb, x, z, tx, tz, 0.045 + r2(salt, k, 0xc6) * 0.035, w + 0.03, h, h + hh, info); stoneTone(mb, k0, t * 0.83 + (salt % 7), 0.2 + r * 0.6); }
}
/** a field gate between two stone posts across the gap A..B (u, v in F): five rails, a brace, the posts; galvanised grey or old timber */
function fieldGate(X, F, A, B, h, postI, barI) {
  const mb = X.mb, P0 = F.P(A[0], A[1], 0), P1 = F.P(B[0], B[1], 0), dx = P1[0] - P0[0], dz = P1[2] - P0[2], L = Math.hypot(dx, dz); if (L < 1) return;
  const tx = dx / L, tz = dz / L, at = (t, y) => [P0[0] + tx * t, y, P0[2] + tz * t];
  for (const t of [0.14, L - 0.14]) { const p = at(t, 0); G.obox(mb, p[0], p[2], tx, tz, 0.14, 0.14, 0, h + 0.35, postI); }
  if (X.d.lod >= 1) return;
  const g0 = 0.32, g1 = L - 0.32; for (let k = 0; k < 5; k++) { const y = 0.3 + k * ((h - 0.35) / 4); beam(mb, at(g0, y), at(g1, y), 0.045, 0.07, barI); }
  beam(mb, at(g0, 0.3), at(g1, h - 0.05), 0.04, 0.06, barI); for (const t of [g0 + 0.03, g1 - 0.03]) beam(mb, at(t, 0.25), at(t, h), 0.07, 0.07, barI);
}
export function farmstead(d, s) {
  const K = knobs(d, s, DEF_FS), F = streetFrame(d.poly), hu = F.hu, hv = F.hv, at = d.at;
  if (2 * hu < 22 || 2 * hv < 14) return farmhouse(d, s);                            // a lot too small for a yard: the farmhouse alone (a laithe when it is long enough)
  const X = ctx(d), pal = s.pal !== undefined ? d.val(s.pal) : at.palette, wallI = wallOf(X, pal), wood = oldWood(X);
  const layout = K.layout >= 0 ? LAYOUTS[Math.round(K.layout) % 3] : (R(d, 1, 0xf5) < 0.5 ? 'U' : R(d, 1, 0xf5) < 0.8 ? 'L' : 'line'), attached = K.attached >= 0 ? K.attached : R(d, 2, 0xf6) < 0.55 ? 1 : 0;
  const lights = K.lights > 0 ? K.lights : R(d, 3, 0xf7) < 0.5 ? 1 : 3, m = 0.6, gap = 1.2, Dh = clamp(2 * hv * 0.28, 6.2, 7.6), Db = 6.6, Ds = 5.4;
  const Hh = Math.max(5.2, 2 * clamp(at.floorH, 2.6, 3.1)), Hb = clamp(Hh - 0.3, 4.4, 5.8), Hs = 3.6, mine = { cart: undefined, outshut: undefined, attached: undefined, shippon: undefined, fold: undefined };
  const own = { pal: s.pal }, out = [], vF = hv - m - 0.3, uL = -hu + m + 0.3, uR = hu - m - 0.3, yardD = 8;
  // the house across the back, its front to the yard
  const Lh = layout === 'line' ? (attached ? clamp(2 * hu * 0.55, 15, 24) : clamp(2 * hu * 0.38, 10, 14)) : attached ? clamp(2 * hu * 0.62, 16, 24) : clamp(2 * hu * 0.42, 10, 15);
  const hu0 = -hu + m, hu1 = Math.min(hu - m, hu0 + Lh), hv0 = -hv + m, hv1 = hv0 + Dh;
  out.push(member(d, farmhouse, rectPoly(F, hu0, hu1, hv0, hv1, 2), { ...own, h: Hh, lights }, 1, { ...mine, attached }));
  let endL = hv1, endR = hv1;
  if (layout === 'line') {                                                           // the barn in the same row, a gap between, its doors to the yard
    const ub0 = hu1 + gap, ub1 = hu - m; if (ub1 - ub0 >= 7) { out.push(member(d, barn, rectPoly(F, ub0, ub1, hv0, hv0 + Db, 2), { ...own, h: Hb, maxLen: 18 }, 2, { ...mine, cart: R(d, 4, 0xf8) < 0.6 ? 1 : 0, outshut: 0 })); endR = hv0 + Db; }
  } else {
    const ub0 = hu - m - Db, ub1 = hu - m, vb0 = hu1 > ub0 - gap ? hv1 + gap : hv0, vb1 = Math.min(vF - yardD * 0.5, vb0 + 16);   // the barn down the right side, its doors to the yard
    if (vb1 - vb0 >= 7) { out.push(member(d, barn, rectPoly(F, ub0, ub1, vb0, vb1, 3), { ...own, h: Hb, maxLen: 18 }, 2, { ...mine, cart: R(d, 4, 0xf8) < 0.6 ? 1 : 0, outshut: R(d, 5, 0xf9) < 0.35 ? 1 : 0 })); endR = vb1; }
    if (layout === 'U' && K.shippon) {                                               // the shippon down the left side: a row of byre doors, a pitching hole over each, small windows between
      const vs0 = hv1 + gap, vs1 = Math.min(vF - yardD * 0.5, vs0 + 15), Ls = vs1 - vs0;
      if (Ls >= 7) { out.push(member(d, barn, rectPoly(F, hu0, hu0 + Ds, vs0, vs1, 1), { ...own, h: Hs, pitch: 0.55, byre: Math.max(3, Math.round(Ls / 3.4)), forking: 2, windows: 1, vents: 0, throughs: 1 }, 3, { ...mine, cart: 0, outshut: 0 })); endL = vs1; }
    }
  }
  // the fold yard: dry-stone walls from the ends of the ranges to a front wall, a field gate in it (on the street side, off the middle)
  if (K.fold) {
    const hw = 1.45, gw = 3.4, gc = clamp((R(d, 6, 0xfa) - 0.5) * 2 * hu * 0.4, uL + gw, uR - gw), sd = (Math.abs(at.lotId | 0) % 9973) * 13;
    dryWall(X, F, [uL, endL], [uL, vF], hw, wallI, sd + 1); dryWall(X, F, [uR, endR], [uR, vF], hw, wallI, sd + 2);
    dryWall(X, F, [uL, vF], [gc - gw / 2, vF], hw, wallI, sd + 3); dryWall(X, F, [gc + gw / 2, vF], [uR, vF], hw, wallI, sd + 4);
    if (K.gate) fieldGate(X, F, [gc - gw / 2, vF], [gc + gw / 2, vF], 1.25, wallI, R(d, 7, 0xfb) < 0.5 ? wood : plain(1, X.sd));
  }
  done(d, Hh, Math.max(Hh, ...out.map((q) => q.height ?? 0)));
}

// ---------------------------------------------------------------- the cottage row: a terrace of Dales stone cottages two-storey cottages sharing their party walls along the lane, each its own width, height, door, windows and porch: a door to one side and a window beside it, or double-fronted with the door in the middle; single sashes or two- and three-light mullioned windows in dressed surrounds, painted frames from the kit; stone stacks on the party walls (on the taller house where two meet) and the end gables; copings and quoins where a house stands clear of its neighbour, so the stepped roofline reads; small front gardens behind low walls (flat copes or cam stones) with a gate and a flagged path. A variation of the farmhouse: the same coursed rubble, surrounds, lights, stone slates, copings, quoins, stacks and kit doors; a better farmhouse wall is a better cottage.
const DEF_C = { cottages: -1, porch: 0.3, garden: 1, slope: 0, pitch: 0.5, trim: 6, mat: 'stone-slate' };
/** everything drawn since vertex k0 and heat entry h0 raised by dy (a cottage a step up the row), the builder's bounds kept */
function lift(mb, k0, h0, dy) {
  if (!dy) return; for (let k = k0; k < mb.nv; k++) { const y = (mb.pos[k * 3 + 1] += dy); if (y < mb.b[1]) mb.b[1] = y; if (y > mb.b[4]) mb.b[4] = y; }
  if (mb.heat) for (let i = h0 + 1; i < mb.heat.length; i += 4) mb.heat[i] += dy;
}
/** an opening as a far note (lod 1): its pale surround and the dark glass or door, two flat panels on the wall */
function note(X, e, c, y0, w, h, trimI) { const s = 0.14; panel(X, e, outlineAt(c, y0 - s, y0 + h + s, w + 2 * s, 'square', 1), 0.015, trimI, false); panel(X, e, outlineAt(c, y0, y0 + h, w, 'square', 1), 0.03, X.dark, false); }
/** a window of n lights in a dressed surround with a sill (one light: a sash; more: a mullioned window), the kit's painted frame in each light; at lod 1 a note */
function cottageWindow(X, d, e, c, y0, W, h, n, o) {
  if (d.lod >= 1) return note(X, e, c, y0, W, h, o.trimI);
  lights(X, e, c, y0, W, h, n, { kind: 'square', s: 0.16, t: 0.06, cw: 0.11, info: o.trimI, fill: X.dark, sill: o.trimI });
  const cw = 0.11, wl = (W - (n - 1) * cw) / n;
  for (let k = 0; k < n; k++) windowFit(d, e, c - W / 2 + wl / 2 + k * (wl + cw), y0, wl, h, { k: o.k * 8 + k, frame: o.frame, lift: 0.035, params: { style: n === 1 ? 'sash' : 'casement', surround: 0, sill: 0, lintel: 0, glass: 0, cols: 1, rows: n === 1 ? 2 : 1, depth: 0.04, frame: 0.045, bars: 0, wet: 0 } });      // wet 0: the kit's run-off streaks hang at its own wall plane, 3.5 cm out here (the facade draws the sill streaks)
}
/** a stone porch over the door at c on the front e: rubble cheeks with dressed jambs, a lintel, a coped gable of stone slates, a flag floor (w wide, dp deep, h to the eave) */
function porch(X, d, e, c, w, dp, h, wallI, roofI, trimI) {
  const mb = X.mb, o = E(e, c, 0, dp / 2), F = frame(o[0], o[2], e.nx, e.nz), t = 0.24, rise = (w / 2) * 0.9; F.hu = dp / 2; F.hv = w / 2;
  const out = edgesOf(F, rectPts(-F.hu, F.hu, -F.hv, F.hv)), inner = edgesOf(F, rectPts(-F.hu, F.hu, -F.hv + t, F.hv - t).reverse());
  stoneWalls(X, [out[0], out[2], inner[0], inner[2]], -0.1, h, wallI);
  for (const sv of [-1, 1]) { const p = F.P(F.hu - 0.06, sv * (F.hv - t / 2), 0); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.07, t / 2 + 0.01, -0.1, h - 0.28, trimI); }
  boxOn(X, out[1], 0, out[1].L, -0.24, 0.05, h - 0.3, h, trimI);
  const uv = uvS(X); tri3(mb, F.P(F.hu, -F.hv, h), F.P(F.hu, F.hv, h), F.P(F.hu, 0, h + rise), [F.ux, 0, F.uz], wallI, uv(0, h), uv(w, h), uv(w / 2, h + rise));
  G.gable(mb, { ...F, hu: F.hu - 0.06 }, h, rise, 0.12, roofI, null);
  if (d.lod < 1) stoneGables(X, F, h, rise, 0.12, trimI, [1]);
  const f = F.P(0.05, 0, 0); G.obox(mb, f[0], f[2], F.ux, F.uz, F.hu + 0.05, F.hv - 0.02, -0.05, 0.1, trimI);
}
/** a low garden gate between stone posts across u0..u1 at v (frame F), facing +v: vertical pales on two rails, painted or bare timber */
function gardenGate(X, F, u0, u1, v, h, postI, gateI) {
  const mb = X.mb; for (const u of [u0, u1]) { const p = F.P(u, v, 0); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.13, 0.13, -0.1, h + 0.22, postI); }
  if (X.d.lod >= 1) return;
  const g0 = u0 + 0.16, g1 = u1 - 0.16, n = Math.max(3, Math.round((g1 - g0) / 0.13));
  for (const y of [0.3, h - 0.18]) beam(mb, F.P(g0, v, y), F.P(g1, v, y), 0.035, 0.07, gateI);
  for (let k = 0; k < n; k++) { const u = g0 + ((k + 0.5) * (g1 - g0)) / n; beam(mb, F.P(u, v + 0.04, 0.12), F.P(u, v + 0.04, h - 0.04), 0.035, 0.07, gateI, [F.vx, 0, F.vz]); }
}
/** one cottage of the row on frame Fk (u along the row, +v to the lane), H to the eave; o: its draw (door side, bays, lights, porch...) and which ends stand clear of their neighbours */
function cottage(X, d, Fk, H, o) {
  const mb = X.mb, lod0 = d.lod < 1, hu = Fk.hu, hv = Fk.hv, rise = hv * o.pitch, uv = uvS(X), edges = edgesOf(Fk, rectPts(-hu, hu, -hv, hv)), { wallI, trimI, roofI } = o;
  stoneWalls(X, edges, o.foot, H, wallI);
  G.gable(mb, { ...Fk, hu: hu - 0.09 }, H, rise, 0.18, roofI, null);                 // flush verges: the slates stop at the party walls, so two roofs never overlap
  for (const sg of [-1, 1]) tri3(mb, Fk.P(sg * hu, -hv, H), Fk.P(sg * hu, hv, H), Fk.P(sg * hu, 0, H + rise), [sg * Fk.ux, 0, sg * Fk.uz], wallI, uv(0, H), uv(2 * hv, H), uv(hv, H + rise));
  if (lod0) { const kc = mb.nv; stoneGables(X, Fk, H, rise, 0.18, trimI, o.clear); stoneTone(mb, kc, 1.7 * o.k + 0.3, 0.55); }      // copes and kneelers of the walling stone, a shade of its own
  const front = edges[2], back = edges[0], cOf = (u) => hu - u, fh = o.fh, wy0 = 0.85, k = o.k;
  // the front: the door (a heavy dressed surround, a stone step, the kit's door) and the windows either side or beside it
  const cd = cOf(o.door), dw = 0.95, dh = 2.05;
  if (lod0) {
    opening(X, front, cd, 0, dw, dh, { kind: 'square', s: 0.22, t: 0.08, info: trimI, fill: X.dark });
    if (!doorFit(d, front, cd, 0, dw - 0.05, dh - 0.04, o.doorCol < 0 ? COL.dark : o.doorCol, { k: k * 8, roles: o.doorCol < 0 ? { frame: o.wood, accent: o.wood, accent2: o.wood } : undefined, params: { style: o.panelled ? 'panelled' : 'plank', surround: 0.02, step: 0, fanlight: 0, handle: 1 } })) planks(X, front, cd, 0, dw - 0.05, dh - 0.04, o.wood);
    if (!o.porch) boxOn(X, front, cd - 0.62, cd + 0.62, -0.02, 0.34, -0.1, 0.13, trimI);
  } else note(X, front, cd, 0, dw, dh, trimI);
  for (const u of o.win) cottageWindow(X, d, front, cOf(u), wy0, o.W, o.h0, o.lights, { trimI, frame: o.frame, k: k * 16 + 1 + Math.round(u * 3) });
  const wy1 = Math.min(fh + 0.55, H - o.h1 - 0.32);
  for (const [u, small] of o.up) cottageWindow(X, d, front, cOf(u), wy1 + (small ? 0.12 : 0), small ? Math.min(o.W, 0.8) : o.W, small ? o.h1 - 0.12 : o.h1, small ? 1 : o.lights, { trimI, frame: o.frame, k: k * 16 + 9 + Math.round(u * 3) });
  if (o.porch) porch(X, d, front, cd, 1.75, o.porch, 2.35, wallI, roofI, trimI);
  // the back: a small window to each floor; a clear end gable: one up in the gable
  for (const [c, y, w, h] of [[back.L * 0.3, wy1, 0.62, 0.8], [back.L * 0.68, wy0 + 0.2, 0.62, 0.85]]) if (lod0) { opening(X, back, c, y, w, h, { kind: 'square', s: 0.14, t: 0.05, info: trimI, fill: X.dark, sill: trimI }); } else note(X, back, c, y, w, h, trimI);
  for (const su of o.ends) { const e = su > 0 ? edges[1] : edges[3]; if (lod0) opening(X, e, e.L / 2, wy1 + 0.2, 0.55, 0.7, { kind: 'square', s: 0.14, t: 0.05, info: trimI, fill: X.dark, sill: trimI }); else note(X, e, e.L / 2, wy1 + 0.2, 0.55, 0.7, trimI); }
  if (lod0 && o.clear.length) quoins(X, Fk, -hu, hu, -hv, hv, 0, H, wallI, o.clear);
  return { rise, top: H + rise };
}
export function cottages(d, s) {
  const K = knobs(d, s, DEF_C), X = ctx(d), mb = X.mb, at = d.at, pal = s.pal !== undefined ? d.val(s.pal) : at.palette;
  const F = streetFrame(d.poly, true), hu = F.hu, hv = F.hv, fh = clamp(at.floorH, 2.5, 3.1), slope = clamp(K.slope, 0, 0.35);
  const wallI = wallOf(X, pal), trimI = trimOf(X, K.trim), roofI = roofOf(d, K.mat), wood = oldWood(X), white = trimOf(X, 7);
  const n = K.cottages > 0 ? clamp(Math.round(K.cottages), 1, 12) : clamp(Math.round((2 * hu) / 6.2), 1, 8);
  let gardenD = K.garden ? clamp(2 * hv - 6.2, 0, 4.5) : 0; if (gardenD < 1.5) gardenD = 0;
  const vf = hv - gardenD, Dh = Math.min(vf + hv, 7.4), vw = hv - 0.3;                // the houses' fronts in line on vf, the gardens' front wall on vw
  // each cottage's own width, height, depth, pitch and step up the slope; then which of its ends stand clear of a neighbour (copings, quoins, stacks)
  const ws = Array.from({ length: n }, (_, k) => 0.78 + R(d, k, 0xc1) * 0.44), sum = ws.reduce((a, b) => a + b, 0), C = [];
  let u0 = -hu;
  for (let k = 0; k < n; k++) {
    const w = (ws[k] / sum) * 2 * hu, r = R(d, k, 0xc2), base = 2 * fh + 0.3, H = Math.max(3.6, base + (r < 0.16 ? -0.85 : r > 0.82 ? 0.5 + R(d, k, 0xc3) * 0.4 : (R(d, k, 0xc3) - 0.5) * 0.24));
    const Dk = Math.max(4.4, Dh - R(d, k, 0xc4) * 0.6), pitch = clamp(K.pitch + (R(d, k, 0xc5) - 0.5) * 0.12, 0.3, 0.8), uc = u0 + w / 2, dy = slope * (uc + hu);
    C.push({ u0, u1: u0 + w, w, uc, H, Dk, pitch, dy, low: r < 0.16, top: dy + H + (Dk / 2) * pitch }); u0 += w;
  }
  const clearOf = (k, su) => { const q = C[k + su]; return !q || C[k].top > q.top + 0.3 || C[k].dy + C[k].H > q.dy + q.H + 0.3; };
  const stacks = C.map(() => []);                                                      // the stacks on the party walls: each on the taller of the two houses that share it
  for (let j = 0; j <= n; j++) {
    const a = C[j - 1], b = C[j], t = !a ? j : !b ? j - 1 : b.top >= a.top ? j : j - 1; if (R(d, j, 0xc6) > (!a || !b ? 0.92 : 0.78)) continue;
    stacks[t].push(t === j ? -1 : 1);
  }
  const frameK = R(d, 0, 0xc7) < 0.78 ? COL.white : R(d, 0, 0xc8) < 0.5 ? COL.dark : COL.green, flat = R(d, 0, 0xc9) < 0.55;   // the row's painted frames; its garden walls coped flat or with cam stones
  let top = 0, eave = 0;
  C.forEach((q, k) => {
    const k0 = mb.nv, h0 = mb.heat?.length ?? 0, Fk = sub(F, q.uc, vf - q.Dk / 2, q.w / 2, q.Dk / 2), hw = q.w / 2;
    const dbl = q.w >= 6.4 && R(d, k, 0xca) < 0.6, side = R(d, k, 0xcb) < 0.5 ? -1 : 1, nl = R(d, k, 0xcc), lights = nl < 0.55 ? 1 : nl < 0.9 || q.w < 6 ? 2 : 3;
    const W = lights === 1 ? 0.82 : lights === 2 ? 1.3 : 1.75, door = dbl ? 0 : q.w < 4.2 ? side * (hw - 0.8) : side * (hw - 0.95);
    const win = dbl ? [-q.w * 0.28, q.w * 0.28] : [clamp(-side * (hw - Math.max(1.3, q.w * 0.27)), -hw + W / 2 + 0.35, hw - W / 2 - 0.35)];
    const up = dbl ? [[-q.w * 0.28, false], [q.w * 0.28, false], ...(R(d, k, 0xcd) < 0.5 ? [[0, true]] : [])] : [[win[0], false], ...(q.w >= 4.2 && R(d, k, 0xcd) < 0.65 ? [[door, true]] : [])];
    const pr = gardenD >= 1.4 && R(d, k, 0xce) < K.porch ? Math.min(1.3, gardenD - 0.55) : 0;
    const clear = [-1, 1].filter((su) => clearOf(k, su)), ends = [-1, 1].filter((su) => !C[k + su]);
    const doorCol = [COL.green, COL.dark, COL.dark, COL.green, COL.dark, -1, -1, COL.white, COL.dark, COL.red][Math.floor(R(d, k, 0xcf) * 10)];      // Dales doors: dark green and black, bare oak, now and then cream or a deep red (-1: bare timber)
    const c = cottage(X, d, Fk, q.H, { k, fh, pitch: q.pitch, foot: -0.4 - slope * q.w, wallI, trimI, roofI, wood, clear, ends, door, win, up, W, lights, h0: lights === 1 ? 1.2 : 1.05, h1: q.low ? 0.75 : lights === 1 ? 1.1 : 0.95, porch: pr, doorCol, panelled: R(d, k, 0xd0) < 0.5, frame: frameK });
    for (const su of stacks[k]) {                                                      // the shaft (its first 20 vertices) takes one stone of the rubble's tone, not the plinth course a plain box reads as
      const p = Fk.P(su * (hw - 0.34), 0, 0), ks = mb.nv; G.chimney(mb, p[0], p[2], F.ux, F.uz, 0.64, 0.52, c.top - 0.5, c.top + 0.8 + R(d, k * 2 + su, 0xd1) * 0.35, wallI, trimI, Math.floor(R(d, k * 2 + su, 0xd2) * 3), X.dark);
      tone(mb, ks, ks + 20, 4.3 * k + su, 0.7);
    }
    if (gardenD) {                                                                     // the front garden: a low wall on the lane with a gate in line with the door, a wall to the neighbour's garden, a flagged path
      const sd = (Math.abs(at.lotId | 0) % 9973) * 13 + k * 7, gc = q.uc + door, gw = 1.05, gh = 0.8, gate = flat ? white : R(d, k, 0xd3) < 0.5 ? wood : accent(COL.green, X.sd);
      const ua = q.u0 + (k === 0 ? 0.26 : 0), ub = q.u1 - (k === n - 1 ? 0.26 : 0);
      if (gc - gw / 2 - ua > 0.3) dryWall(X, F, [ua, vw], [gc - gw / 2 - 0.13, vw], gh, wallI, sd + 1, flat);
      if (ub - gc - gw / 2 > 0.3) dryWall(X, F, [gc + gw / 2 + 0.13, vw], [ub, vw], gh, wallI, sd + 2, flat);
      gardenGate(X, F, gc - gw / 2, gc + gw / 2, vw, gh, trimI, gate);
      const step = k > 0 ? q.dy - C[k - 1].dy : 0;
      for (const [u, sk] of [[q.u0 + (k === 0 ? 0.26 : 0), 3], ...(k === n - 1 ? [[q.u1 - 0.26, 4]] : [])]) { const kk = mb.nv, hh = mb.heat?.length ?? 0; dryWall(X, F, [u, vf + 0.05], [u, vw - 0.25], gh + (sk === 3 ? step : 0), wallI, sd + sk, flat); if (sk === 3 && step) lift(mb, kk, hh, -step); }
      if (d.lod < 1) { const v0 = vf + (pr || 0) + 0.05, v1 = vw - 0.28, nf = Math.max(1, Math.floor((v1 - v0) / 0.6)); for (let f = 0; f < nf; f++) { const a = v0 + ((v1 - v0) * f) / nf, b = v0 + ((v1 - v0) * (f + 1)) / nf - 0.03, p = F.P(gc + (R(d, k * 16 + f, 0xd4) - 0.5) * 0.06, (a + b) / 2, 0), kk = mb.nv; G.obox(mb, p[0], p[2], F.ux, F.uz, 0.42 + R(d, k * 16 + f, 0xd5) * 0.06, (b - a) / 2, -0.06, 0.03, trimI); stoneTone(mb, kk, 3.1 * f + k, 0.4 + 0.2 * f); } }
    }
    lift(mb, k0, h0, q.dy); top = Math.max(top, q.dy + c.top + 1.2); eave = Math.max(eave, q.dy + q.H);
  });
  done(d, eave, top);
}

// ---------------------------------------------------------------- the machiya
const DEF_M = { upper: 'lattice', pent: 1, roofKind: 'kawara', lanterns: 1, dashi: 0.55, eave: 1.45, pitch: 0.46, sign: 1 };
/** a timber box on wall e (c0..c1 along it, o0..o1 out of it, y0..y1): a post, a rail, a beam, a cloth; no facade coordinates, so painted and dark parts stay flat colours */
function slat(X, e, c0, c1, o0, o1, y0, y1, info) { const p = E(e, (c0 + c1) / 2, 0, (o0 + o1) / 2); G.obox(X.mb, p[0], p[2], e.ux, e.uz, (c1 - c0) / 2, (o1 - o0) / 2, y0, y1, info); }
/** a lattice of square bars over a dark opening on edge e: c0..c1 along it, y0..y1, bars `step` apart, z out of the edge; rails top and bottom */
function lattice(X, e, c0, c1, y0, y1, step, z, barI, voidI) {
  const mb = X.mb; if (voidI) panel(X, e, [[c0, y0], [c1, y0], [c1, y1], [c0, y1]], z, voidI, false);
  const n = Math.max(2, Math.round((c1 - c0) / (X.fine === false ? step * 3 : step)));       // the endless city (no fittings) draws a third of the bars
  for (let k = 1; k < n; k++) { const c = c0 + ((c1 - c0) * k) / n, p = E(e, c, 0, z + 0.03); G.obox(mb, p[0], p[2], e.ux, e.uz, 0.016, 0.022, y0, y1, barI, { top: false }); }
  for (const y of [y0, y1]) slat(X, e, c0, c1, z, z + 0.06, y - 0.035, y + 0.035, barI);
}
/** a pair of sliding doors (paper or glass in a timber grid) at c on edge e, w x h from y0 */
function shoji(X, e, c, y0, w, h, z, paperI, barI) {
  panel(X, e, [[c - w / 2, y0], [c + w / 2, y0], [c + w / 2, y0 + h], [c - w / 2, y0 + h]], z, paperI, false);
  const n = X.fine === false ? 2 : 4;
  for (let k = 0; k <= n; k++) { const cc = c - w / 2 + (w * k) / n; slat(X, e, cc - 0.022, cc + 0.022, z, z + 0.035, y0, y0 + h, barI); }
  for (let k = 0; k <= n; k++) { const y = y0 + (h * k) / n; slat(X, e, c - w / 2, c + w / 2, z, z + 0.035, y - 0.02, y + 0.02, barI); }
}
/** a paper lantern hanging at p (its top): a chochin, a short round drum of paper between two dark rims, on a cord */
function chochin(mb, p, r, h, paperI, darkI) { mb.cyl(p[0], p[2], r * 0.8, r, p[1] - h, p[1] - h * 0.85, 8, paperI); mb.cyl(p[0], p[2], r, r, p[1] - h * 0.85, p[1] - h * 0.15, 8, paperI); mb.cyl(p[0], p[2], r, r * 0.8, p[1] - h * 0.15, p[1], 8, paperI); mb.cyl(p[0], p[2], r * 0.55, r * 0.55, p[1] - h - 0.04, p[1] - h + 0.02, 6, darkI); mb.cyl(p[0], p[2], r * 0.55, r * 0.55, p[1] - 0.02, p[1] + 0.04, 6, darkI); }
export function machiya(d, s) {
  const K = knobs(d, s, DEF_M), X = ctx(d), mb = X.mb, at = d.at, lod0 = d.lod < 1, sd = X.sd, fine = kitOn(d); X.fine = fine;      // fine: the fittings are on (the recipe, Add); the endless city keeps the tiles, rafters and stones to the shader
  const F = streetFrame(d.poly, true), hu = F.hu, hv = F.hv, Hw = s.h !== undefined ? d.val(s.h) : Math.max(4.6, Math.max(2, at.floors) * at.floorH);
  const h1 = clamp(Hw * 0.54, 2.6, 3.3), h2 = clamp(Hw - h1, 1.9, 3.0), ye = h1 + h2, dashi = clamp(K.dashi, 0, Math.min(0.9, hv * 0.3)), vg = hv - dashi;
  // timber: the facade's timber style everywhere, charred dark cedar on the walls and posts (facade.js: board walls at a low tone), the koshi lattice its weathered, faded grey-brown (the timber flagged by bay code 255); the noren a faded indigo cloth
  const wood = inf(KIND.roof, 4, sd), faded = inf(KIND.roof, 4, sd, 255), dark = accent(COL.dark, sd), paper = accent(COL.white, sd), plaster = wallOf(X, 7), stone = wallOf(X, 6), shingle = K.roofKind === 'shingle', indigo = plain(2, sd);
  // board walls (itabari) are the facade's timber roof style on a wall: its planks run down the slope, so on a wall they stand as vertical boards with their joints
  const boards = inf(KIND.roof, 4, sd), roofI = shingle ? boards : roofOf(d, 'kawara'), upperI = K.upper === 'plaster' ? plaster : boards;      // boards roof: planks down the slope; kawara: the slate stack's dark grey
  // ---- masses (every level of detail): the ground storey set back, the upper one over it, the soffit between, the pent roof, the main roof
  const gE = edgesOf(F, rectPts(-hu, hu, -hv, vg)), uE = edgesOf(F, rectPts(-hu, hu, -hv, hv));
  for (const e of gE) flatWall(mb, e, 0, h1, boards);
  for (const e of uE) flatWall(mb, e, h1, ye, e.i === 2 && K.upper === 'balcony' ? boards : upperI);
  if (dashi > 0.05) G.quad(mb, [F.P(-hu, vg, h1), F.P(hu, vg, h1), F.P(hu, hv, h1), F.P(-hu, hv, h1)], 'down', wood);
  const pOut = K.pent ? 1.15 : 0, pTop = h1 + 0.28, pLow = pTop - pOut * 0.4;
  if (K.pent) { G.quad(mb, [F.P(-hu - 0.1, hv, pTop), F.P(hu + 0.1, hv, pTop), F.P(hu + 0.1, hv + pOut, pLow), F.P(-hu - 0.1, hv + pOut, pLow)], 'up', roofI); G.quad(mb, [F.P(-hu - 0.1, hv, pTop - 0.08), F.P(hu + 0.1, hv, pTop - 0.08), F.P(hu + 0.1, hv + pOut, pLow - 0.08), F.P(-hu - 0.1, hv + pOut, pLow - 0.08)], 'down', wood); }
  const ov = clamp(K.eave, 0.3, 2), rise = Math.min(hv * K.pitch, 4.5), ridge = ye + rise, sl = rise / hv, U = hu + ov * 0.5, V = hv + ov, ey = ye - sl * ov;
  G.gable(mb, F, ye, rise, ov, roofI, upperI);
  if (lod0) {
    const front = gE[2], up = uE[2], nb = Math.max(2, Math.round((2 * hu) / 1.82)), bw = (2 * hu) / nb, doorK = Math.min(nb - 1, Math.floor(R(d, 1, 0xa1) * nb * 0.6 + nb * 0.2));
    // the stone plinth and the ground storey's posts, sill, head beam and the board over it
    { const p = F.P(0, (vg - hv) / 2, 0); G.obox(mb, p[0], p[2], F.ux, F.uz, hu + 0.06, (vg + hv) / 2 + 0.06, -0.4, 0.14, stone); }
    const yH = h1 - 0.22;                                                            // the head beam: the koshi runs from the sill up to it, across the whole ground floor
    for (let k = 0; k <= nb; k++) { const c = Math.min(front.L - 0.06, Math.max(0.06, k * bw)); slat(X, front, c - 0.065, c + 0.065, 0, 0.13, 0.14, h1, boards); }
    slat(X, front, 0, front.L, 0, 0.1, 0.14, 0.3, wood); slat(X, front, 0, front.L, 0, 0.12, yH, yH + 0.14, boards);
    for (let k = 0; k < nb; k++) {
      const c0 = k * bw + 0.07, c1 = (k + 1) * bw - 0.07, cm = (c0 + c1) / 2;
      if (k === doorK) {                                                             // the entrance: lattice-paned sliding doors, a lattice transom over them, and the noren (a split curtain of indigo
        const yd = Math.min(2.15, yH - 0.25), nn = c1 - c0 > 1.4 ? 4 : 3, wn = (c1 - c0 - 0.06) / nn;      // cloth on a rod, hung to about chest height, a pale crest on the middle panels)
        shoji(X, front, cm, 0.3, c1 - c0, yd - 0.3, 0.02, paper, faded); lattice(X, front, c0, c1, yd + 0.04, yH, 0.06, 0.03, faded, dark);
        slat(X, front, c0 - 0.04, c1 + 0.04, 0.16, 0.19, yH - 0.06, yH - 0.03, dark);
        for (let q = 0; q < nn; q++) { const a = c0 + 0.03 + wn * q, z = 0.2 + (q % 2) * 0.012, yb = yH - 0.95 - (R(d, 30 + q, 0xa3) - 0.5) * 0.04; slat(X, front, a + 0.012, a + wn - 0.012, z, z + 0.015, yb, yH - 0.05, indigo); if (q === Math.floor((nn - 1) / 2) || q === Math.ceil((nn - 1) / 2)) slat(X, front, a + wn * 0.3, a + wn * 0.7, z + 0.015, z + 0.02, yb + 0.32, yb + 0.5, paper); }
        continue;
      }
      lattice(X, front, c0, c1, 0.3, yH, 0.085, 0.03, faded, dark);                 // koshi: a fine lattice of square bars over the dark rooms, faded by the weather
    }
    // beam ends carrying the upper storey out over the street, under its floor
    if (dashi > 0.05) for (let k = 0; k <= nb; k++) { const u = clamp(hu - k * bw, -hu + 0.08, hu - 0.08); beam(mb, F.P(u, vg - 0.1, h1 - 0.12), F.P(u, hv + 0.14, h1 - 0.12), 0.14, 0.2, dark); }
    // the upper front: a lattice band, white plaster in a timber frame, or a balcony with sliding doors
    for (let k = 0; k <= nb; k++) { const c = Math.min(up.L - 0.06, Math.max(0.06, k * bw)); slat(X, up, c - 0.06, c + 0.06, 0, 0.1, h1, ye, dark); }
    slat(X, up, 0, up.L, 0, 0.11, h1, h1 + 0.16, dark); slat(X, up, 0, up.L, 0, 0.11, ye - 0.2, ye, dark);
    if (K.upper === 'plaster') { for (let k = 0; k < nb; k++) if (k % 2 === 1 || nb === 2) { const c0 = k * bw + 0.3, c1 = (k + 1) * bw - 0.3; lattice(X, up, c0, c1, h1 + 0.6, Math.min(ye - 0.45, h1 + 1.5), 0.07, 0.02, faded, dark); } slat(X, up, 0, up.L, 0, 0.09, h1 + 0.5, h1 + 0.6, dark); }
    else if (K.upper === 'balcony') {
      for (let k = 0; k < nb; k++) shoji(X, up, (k + 0.5) * bw, h1 + 0.2, bw - 0.14, ye - h1 - 0.45, 0.02, paper, dark);
      const bo = 0.75, y0 = h1 + 0.2, pb = F.P(0, hv + bo / 2, 0); G.obox(mb, pb[0], pb[2], F.ux, F.uz, hu - 0.05, bo / 2, y0 - 0.12, y0, wood);
      const ef = edgesOf(F, rectPts(-hu + 0.05, hu - 0.05, hv, hv + bo))[2]; lattice(X, ef, 0, ef.L, y0 + 0.12, y0 + 0.88, 0.11, 0, dark, null);
    } else { lattice(X, up, 0.14, up.L - 0.14, h1 + 0.5, ye - 0.35, 0.1, 0.03, faded, dark); slat(X, up, 0, up.L, 0, 0.13, h1 + 0.42, h1 + 0.52, dark); }
    // the sides and the back: posts a ken apart, the floor beams, a rail, so the timber frame reads all round the house (over white plaster it is the half-timbered upper storey)
    if (fine) for (const [e, y0, y1] of [[gE[0], 0.14, h1], [gE[1], 0.14, h1], [gE[3], 0.14, h1], [uE[0], h1, ye], [uE[1], h1, ye], [uE[3], h1, ye]]) {
      const n = Math.max(1, Math.round(e.L / 1.82));
      for (let k = 0; k <= n; k++) { const c = clamp((e.L * k) / n, 0.06, e.L - 0.06); slat(X, e, c - 0.06, c + 0.06, 0, 0.06, y0, y1, dark); }
      slat(X, e, 0, e.L, 0, 0.07, y1 - 0.16, y1, dark); slat(X, e, 0, e.L, 0, 0.05, y0 + (y1 - y0) * 0.42, y0 + (y1 - y0) * 0.42 + 0.08, dark);
    }
    // the pent roof's tiles and fascia, its brackets
    if (K.pent) {
      beam(mb, F.P(-hu - 0.1, hv + pOut, pLow - 0.04), F.P(hu + 0.1, hv + pOut, pLow - 0.04), 0.07, 0.14, dark);
      if (!shingle && fine) { for (let u = -hu + 0.05; u <= hu + 0.05; u += 0.27) beam(mb, F.P(u, hv + pOut, pLow + 0.03), F.P(u, hv + 0.05, pTop + 0.03), 0.11, 0.06, roofI); beam(mb, F.P(-hu - 0.1, hv + pOut - 0.02, pLow + 0.05), F.P(hu + 0.1, hv + pOut - 0.02, pLow + 0.05), 0.13, 0.11, roofI); }
      for (let k = 0; k <= nb; k += Math.max(1, Math.floor(nb / 3))) { const u = clamp(hu - k * bw, -hu + 0.1, hu - 0.1); beam(mb, F.P(u, hv, pTop - 0.45), F.P(u, hv + pOut * 0.7, pLow - 0.1), 0.07, 0.07, dark); }
    }
    // the main roof: exposed rafters and the soffit under the deep eaves, bargeboards up the verges, then kawara (rows of round tiles, the eave's end tiles, a heavy ridge with end tiles)
    // or boards held down by battens and stones
    for (const sv of [-1, 1]) {
      G.quad(mb, [F.P(-hu, sv * hv, ye - 0.07), F.P(hu, sv * hv, ye - 0.07), F.P(U, sv * V, ey - 0.07), F.P(-U, sv * V, ey - 0.07)], 'down', wood);     // the boards under the tiles, a roof's thickness down
      const n = fine ? Math.max(3, Math.round((2 * hu) / 0.46)) : -1; for (let k = 0; k <= n; k++) { const u = -hu + 0.1 + ((2 * hu - 0.2) * k) / n; beam(mb, F.P(u, sv * hv, ye - 0.14), F.P(u, sv * (V - 0.05), ey - 0.14), 0.08, 0.11, dark); }
      beam(mb, F.P(-U, sv * V, ey - 0.06), F.P(U, sv * V, ey - 0.06), 0.06, 0.16, dark);
    }
    for (const su of [-1, 1]) for (const sv of [-1, 1]) beam(mb, F.P(su * U, sv * V, ey - 0.08), F.P(su * U, 0, ridge - 0.08), 0.05, 0.3, dark);
    for (const su of [-1, 1]) { const p = F.P(su * hu, 0, 0); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.06, hv, ye - 0.16, ye, dark); beam(mb, F.P(su * (hu + 0.04), 0, ye), F.P(su * (hu + 0.04), 0, ridge - 0.1), 0.12, 0.12, dark); }
    if (!shingle) {
      for (const sv of [-1, 1]) {
        if (fine) for (let u = -U + 0.14; u <= U - 0.1; u += 0.27) { beam(mb, F.P(u, sv * (V - 0.02), ey + 0.04), F.P(u, sv * 0.14, ridge - 0.02), 0.12, 0.07, roofI); beam(mb, F.P(u, sv * (V - 0.03), ey + 0.05), F.P(u, sv * (V + 0.05), ey + 0.02), 0.15, 0.15, roofI); }      // each row of round tiles ends in a round end tile at the eave
        beam(mb, F.P(-U, sv * (V - 0.03), ey + 0.06), F.P(U, sv * (V - 0.03), ey + 0.06), 0.16, 0.13, roofI);
      }
      // the ridge: a bed, courses of flat noshi tiles stepping in, a round cap tile on top, and an onigawara (the ridge-end tile) standing up at each end with its two horns
      const nN = fine ? 4 : 2, yC = ridge + 0.07 + nN * 0.075;
      beam(mb, F.P(-U + 0.1, 0, ridge - 0.02), F.P(U - 0.1, 0, ridge - 0.02), 0.56, 0.2, roofI);
      for (let k = 0; k < nN; k++) beam(mb, F.P(-U + 0.1, 0, ridge + 0.1 + k * 0.075), F.P(U - 0.1, 0, ridge + 0.1 + k * 0.075), 0.48 - k * 0.05, 0.065, roofI);
      beam(mb, F.P(-U + 0.1, 0, yC + 0.04), F.P(U - 0.1, 0, yC + 0.04), 0.2, 0.14, roofI);
      for (const su of [-1, 1]) { const p = F.P(su * (U - 0.12), 0, 0); G.obox(mb, p[0], p[2], F.ux, F.uz, 0.08, 0.3, ridge - 0.1, yC + 0.42, roofI); if (fine) for (const sv of [-1, 1]) { const q = F.P(su * (U - 0.12), sv * 0.22, 0); G.obox(mb, q[0], q[2], F.ux, F.uz, 0.07, 0.07, yC + 0.42, yC + 0.6, roofI); } }
    } else {
      const stoneI = plain(1, sd);
      for (const sv of [-1, 1]) for (const f of [0.22, 0.52, 0.8]) {
        const v = sv * V * (1 - f), y = ey + (ridge - ey) * f;
        beam(mb, F.P(-U + 0.05, v, y + 0.04), F.P(U - 0.05, v, y + 0.04), 0.08, 0.06, wood);
        const n = Math.max(3, Math.round((2 * U) / (fine ? 0.62 : 1.6))); for (let k = 0; k < n; k++) { const u = -U + 0.3 + ((2 * U - 0.6) * (k + R(d, k * 7 + Math.round(f * 10), 0xa7) * 0.6)) / n, p = F.P(u, v, 0), r = 0.11 + R(d, k * 5 + Math.round(f * 10), 0xa8) * 0.08; G.obox(mb, p[0], p[2], F.ux, F.uz, r * 1.2, r, y - 0.02, y + r * 1.1, stoneI); }
      }
      beam(mb, F.P(-U + 0.05, 0, ridge + 0.06), F.P(U - 0.05, 0, ridge + 0.06), 0.4, 0.12, wood);
    }
    // lanterns: a chochin hanging from the pent roof by the door, a box lantern on a bracket at the corner of the upper storey, and a second chochin at the far end
    if (K.lanterns > 0) {
      const ud = hu - (doorK + 1) * bw + 0.1, pc = F.P(clamp(ud, -hu + 0.3, hu - 0.3), hv + Math.max(0.35, pOut * 0.55), 0), yTop = (K.pent ? pLow + (pTop - pLow) * 0.4 : h1) - 0.05;
      beam(mb, [pc[0], yTop + 0.25, pc[2]], [pc[0], yTop - 0.02, pc[2]], 0.015, 0.015, dark); chochin(mb, [pc[0], yTop, pc[2]], 0.2, 0.5, paper, dark);
      const glows = (d.glows ??= []); glows.push(pc[0], yTop - 0.25, pc[2], 1);      // emitter slots: [x, y, z, kind] 1 a paper chochin, 2 a box lantern
      if (K.lanterns > 1) {
        const su = doorK < nb / 2 ? -1 : 1, a = F.P(su * (hu - 0.25), hv, 0), b = F.P(su * (hu - 0.25), hv + 0.5, 0), yb = h1 + 0.95;
        beam(mb, [a[0], yb + 0.45, a[2]], [b[0], yb + 0.45, b[2]], 0.04, 0.04, dark); G.obox(mb, b[0], b[2], F.ux, F.uz, 0.16, 0.16, yb - 0.1, yb + 0.4, paper); G.obox(mb, b[0], b[2], F.ux, F.uz, 0.19, 0.19, yb + 0.4, yb + 0.47, dark); G.obox(mb, b[0], b[2], F.ux, F.uz, 0.18, 0.18, yb - 0.14, yb - 0.1, dark); glows.push(b[0], yb + 0.15, b[2], 2);
      }
      if (K.lanterns > 2) { const q = F.P(clamp(-ud, -hu + 0.3, hu - 0.3), hv + Math.max(0.35, pOut * 0.55), 0); chochin(mb, [q[0], yTop, q[2]], 0.18, 0.45, paper, dark); glows.push(q[0], yTop - 0.22, q[2], 1); }
    }
    // a sign board standing on the post beside the door
    if (K.sign) { const c = Math.min(front.L - 0.2, (doorK + 1) * bw), p = E(front, c, 0, 0.2); G.obox(mb, p[0], p[2], front.ux, front.uz, 0.19, 0.025, 1.1, 2.3, dark); const q = E(front, c, 0, 0.23); G.obox(mb, q[0], q[2], front.ux, front.uz, 0.15, 0.01, 1.18, 2.22, wood); }
  }
  done(d, ye, ridge + (shingle ? 0.12 : 0.44));
}

/** close a vernacular building like a landmark: the deriver's prism, top and height for the ops after it (trees, fences) and the recipe's fit */
function done(d, H, top) {
  const poly = d.poly; if (d.pending) d.ledge();
  d.prism = { poly, y0: 0, y1: H }; d.top = { poly, y: H }; d.y = H; d.height = Math.max(d.height ?? 0, top); d.rf = null; if (!d.first) d.first = poly;
}

export const VERNACULAR_OPS = { barn, farmhouse, farmstead, cottages, machiya };
/** the vernacular types the building recipe's dial `vernacular` picks in any style (a style's own rules may place them too: english-village vl.barn, japanese-post-town jp.machiya) */
export const VERNACULAR_RULES = { 'vn.barn': [{ op: 'barn' }], 'vn.farmhouse': [{ op: 'farmhouse' }], 'vn.farmstead': [{ op: 'farmstead' }], 'vn.cottages': [{ op: 'cottages' }], 'vn.machiya': [{ op: 'machiya' }] };
void KIND;
