// The extra operators of the building grammar (the ones styles use): roofs, facade features, rooftop things, yards, fences, trees, wires. Each is `(d, s) => void`:
// d = the Deriver of one building (grammar.js), s = the rule step as written in the data (numbers, "$attribute" strings, ["mul", a, b] expressions: d.val evaluates them).
// Everything is a pure function of the lot id and the rule, so a chunk built alone or among others gives the same bits. Decorations only run at level of detail 0.
import { r2, hash } from './rng.js';
import { area, obb, pointIn, inset } from './geom.js';
import { KIND } from './mesh.js';
import * as G from './parts.js';
import { speciesSeed } from './styles/vegetation.js';
import { instTree } from './furniture.js';
import { kitOn, balconyRail, windowFit, shutterFit, doorFit, awningFit, acFit, signFit, drainFit, moodOf, lampFit, potFit } from './detail.js';
import { oldOpenings, oldDoorBay } from './old-facade.js';
const { COL, inf, plain, accent, roofI, roofInfo } = G;
const matInfo = (d, mat) => { const m = d.val(mat ?? 'tile'); return roofInfo(m === 'tile' && d.at.roofTone ? d.at.roofTone : m, d.at.seed8); };
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

// ---------------------------------------------------------------- helpers
/** The edges of a polygon: which = 'front' (street side, tag 1) | 'rest' | 'all' | 'main' (the longest front edge). Each with its frame and bay count. */
export function edgesOf(d, poly, which = 'front') {
  const p = poly.p, t = poly.t, n = t.length, out = []; let fe = null;
  for (let i = 0; i < n; i++) {
    const tag = t[i]; if ((which === 'rest' || which === 'rear') && tag === 1) continue; if ((which === 'front' || which === 'main') && tag !== 1) continue;
    if (which === 'rear') { if (!fe) { let fl = 0; for (let q = 0; q < n; q++) if (t[q] === 1) { const q2 = (q + 1) % n, ex = p[2 * q2] - p[2 * q], ez = p[2 * q2 + 1] - p[2 * q + 1], L = Math.hypot(ex, ez); if (L > fl) { fl = L; fe = [ex / L, ez / L]; } } fe = fe ?? [1, 0]; } const j0 = (i + 1) % n, dx0 = p[2 * j0] - p[2 * i], dz0 = p[2 * j0 + 1] - p[2 * i + 1], L0 = Math.hypot(dx0, dz0) || 1; if (Math.abs((dx0 * fe[0] + dz0 * fe[1]) / L0) < 0.75) continue; }
    const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1.2) continue;
    out.push({ i, ax, az, bx, bz, L, ux: (bx - ax) / L, uz: (bz - az) / L, nx: (bz - az) / L, nz: -(bx - ax) / L, tag, bays: Math.max(1, Math.round(L / d.at.bayW)) });
  }
  if (which === 'main' && out.length > 1) { out.sort((a, b) => b.L - a.L); out.length = 1; }
  return out;
}
function floorsOf(d, s, def = [1, -1]) {
  const pr = d.prism, fh = d.at.floorH, nF = Math.max(1, Math.round((pr.y1 - pr.y0) / fh));
  let f0 = s.from !== undefined ? d.val(s.from) : def[0], f1 = s.to !== undefined ? d.val(s.to) : def[1]; if (f0 < 0) f0 += nF; if (f1 < 0) f1 += nF;
  return { nF, f0: clamp(Math.round(f0), 0, nF - 1), f1: clamp(Math.round(f1), 0, nF - 1), y0: pr.y0, fh, step: s.every ? Math.max(1, Math.round(d.val(s.every))) : 1 };
}
const R = (d, k, salt) => r2(d.at.lotId, k, salt);
/** Pick one of a list by hash: pal(d, [..], k). */
const pickOf = (d, list, k, salt = 0x55) => list[Math.floor(R(d, k, salt) * list.length)];
const mainFront = (d, poly) => edgesOf(d, poly ?? (d.prism ? d.prism.poly : d.lot.poly), 'main')[0] ?? null;

// ---------------------------------------------------------------- roofs
const MATS = { gravel: 0, tile: 1, paved: 8, lawn: 9 };
export const EXT_ROOFS = new Set(['hip', 'mansard', 'shed', 'stepped', 'pyramid', 'slab']);
export function roofX(d, s, type) {
  const pc = d.pending; if (!pc) return; const { mb, at } = d, p = pc.poly.p, y = pc.y; d.pending = null; d.top = { poly: pc.poly, y };
  if (type === 'none') return;
  const flat = () => { mb.cap(p, y, d.info(KIND.roof, 0)); d.rf = { type: 'flat', F: null, y, rise: 0 }; };
  if (type === 'slab' || type === 'flat') { mb.cap(p, y, matInfo(d, s.mat ?? 'gravel')); d.rf = { type: 'flat', F: null, y, rise: 0 }; d.height = y; return; }   // a flat roof in a chosen material
  const ob = obb(p), fill = area(p) / (4 * ob.hu * ob.hv);
  if (fill < 0.55 || ob.hu < 1.4 || ob.hv < 1.1) { flat(); return; }
  if (fill < 0.84) { mb.cap(p, y, d.info(KIND.roof, 0)); const k = Math.max(Math.sqrt(fill), 0.8); ob.hu *= k; ob.hv *= k; }   // a crooked footprint: a flat deck under a roof of the same area
  const ridge = d.val(s.ridge ?? 'long'); let alongU = true;
  if (ridge === 'short') alongU = false;
  else if (ridge === 'front' || ridge === 'side') { const e = mainFront(d, pc.poly); if (e) { const par = Math.abs(e.ux * ob.ux + e.uz * ob.uz) >= Math.abs(e.ux * ob.vx + e.uz * ob.vz); alongU = ridge === 'front' ? par : !par; } }
  let F = G.frameOf(ob, alongU); const pitch = d.val(s.pitch ?? 0.7), ov = d.val(s.overhang ?? 0.3), maxRise = d.val(s.maxRise ?? 6);
  const iR = matInfo(d, s.mat), pal = at.palette, iG = plain(d.val(s.gablePal ?? pal), at.seed8), rise = Math.min(F.hv * pitch, maxRise);
  const fe = mainFront(d, pc.poly), dirV = fe ? Math.sign(fe.nx * F.vx + fe.nz * F.vz) || 1 : 1;
  switch (type) {
    case 'gable': G.gable(mb, F, y, rise, ov, iR, iG); d.rf = { type: 'gable', F, y, rise, dirV }; d.height = y + rise; break;
    case 'stepped': {
      G.gable(mb, F, y, rise, ov, iR, iG); d.rf = { type: 'gable', F, y, rise, dirV }; d.height = y + rise;
      if (d.lod < 1) for (const e of edgesOf(d, pc.poly, 'front')) { if (Math.abs(e.ux * F.ux + e.uz * F.uz) > 0.3) continue; G.steppedGable(mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, y, rise, Math.max(2, Math.round(d.val(s.steps ?? 3))), iG, 0.3); }
      break; }
    case 'hip': G.hip(mb, F, y, rise, ov, iR); d.rf = { type: 'hip', F, y, rise, dirV }; d.height = y + rise; break;
    case 'pyramid': { const a = F.P(0, 0, y + rise), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) { const [a1, b1] = C[k], [a2, b2] = C[(k + 1) % 4]; G.tri(mb, F.P(a1 * (F.hu + ov), b1 * (F.hv + ov), y), F.P(a2 * (F.hu + ov), b2 * (F.hv + ov), y), a, 'up', iR); } d.rf = { type: 'hip', F, y, rise, dirV }; d.height = y + rise; break; }
    case 'mansard': {
      const h1 = d.val(s.h1 ?? 2.8), run = d.val(s.run ?? 1.5), top = d.val(s.top ?? 0.9), r = G.mansard(mb, F, y, h1, run, ov, top, iR, s.topMat !== undefined ? roofInfo(d.val(s.topMat), at.seed8) : iR);
      d.rf = { type: 'mansard', F, y, rise: h1 + top, h1, run, dirV, F2: r.F }; d.height = y + h1 + top; break; }
    case 'shed': { if (dirV > 0) F = { ...F, ux: -F.ux, uz: -F.uz, vx: -F.vx, vz: -F.vz, P: (u, v, yy) => [F.cx - F.ux * u - F.vx * v, yy, F.cz - F.uz * u - F.vz * v] }; const r = Math.min(F.hv * 2 * pitch, maxRise); G.shed(mb, F, y, r, ov, iR, iG); d.rf = { type: 'shed', F, y, rise: r, dirV: -1 }; d.height = y + r; break; }
    default: flat();
  }
  if (type !== 'mansard' && d.lod < 1 && ov > 0.25 && d.rf.F && (type === 'gable' || type === 'hip' || type === 'stepped')) {   // the underside of the eaves
    const F2 = d.rf.F, U = F2.hu + (type === 'hip' ? ov : ov * 0.5), V = F2.hv + ov, sl = rise / F2.hv, ey = y - sl * ov, soff = plain(s.rafters ? 5 : pal, at.seed8);
    for (const sg of [-1, 1]) G.quad(mb, [F2.P(-F2.hu, sg * F2.hv, y), F2.P(F2.hu, sg * F2.hv, y), F2.P(U, sg * V, ey), F2.P(-U, sg * V, ey)], 'down', soff);
    if (type === 'hip') for (const sg of [-1, 1]) G.quad(mb, [F2.P(sg * F2.hu, -F2.hv, y), F2.P(sg * F2.hu, F2.hv, y), F2.P(sg * U, V, ey), F2.P(sg * U, -V, ey)], 'down', soff);     // the hip's ends have eaves too
    if (s.rafters) {                                                                                  // the old town's deep eave rests on rafter ends, dark timber under the long sides
      const ri = plain(5, at.seed8), n = Math.max(2, Math.round((2 * F2.hu - 0.3) / 0.62));
      for (const sg of [-1, 1]) for (let k = 0; k <= n; k++) { const u = -F2.hu + 0.15 + ((2 * F2.hu - 0.3) * k) / n; rafter(mb, F2.P(u, sg * F2.hv, y), F2.P(u, sg * (V - 0.04), y - sl * (ov - 0.04)), [F2.ux, F2.uz], 0.1, 0.14, ri); }
    }
  }
}
/** a rafter end under an eave: a timber w wide and h deep hanging under the line A -> B (the soffit), cut square at B; su the unit direction across it (x, z) */
function rafter(mb, A, B, su, w, h, info) {
  const P = (p, a, b) => [p[0] + (a * su[0] * w) / 2, p[1] - (b ? h : 0), p[2] + (a * su[1] * w) / 2], ox = B[0] - A[0], oz = B[2] - A[2], L = Math.hypot(ox, oz) || 1;
  const a0 = P(A, -1, 0), a1 = P(A, 1, 0), b0 = P(B, -1, 0), b1 = P(B, 1, 0), a0d = P(A, -1, 1), a1d = P(A, 1, 1), b0d = P(B, -1, 1), b1d = P(B, 1, 1);
  G.quad(mb, [a0, b0, b0d, a0d], [-su[0], 0, -su[1]], info); G.quad(mb, [a1, b1, b1d, a1d], [su[0], 0, su[1]], info);
  G.quad(mb, [a0d, b0d, b1d, a1d], 'down', info); G.quad(mb, [b0, b1, b1d, b0d], [ox / L, 0, oz / L], info);
}

// ---------------------------------------------------------------- facade features
export function balcony(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [1, -1]), mode = s.mode ?? 'run', depth = d.val(s.depth ?? 1.2), slabPal = d.val(s.slab ?? at.palette), railPal = d.val(s.railc ?? 5), rail = s.rail ?? 'iron', rh = d.val(s.h ?? 1.0), span = d.val(s.span ?? 0.86), chance = s.chance !== undefined ? d.val(s.chance) : 1;
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    for (let f = fl.f0; f <= fl.f1; f += fl.step) {
      const y = fl.y0 + f * fl.fh + 0.02; if (chance < 1 && R(d, e.i * 64 + f, 0x91) > chance) continue;
      if (mode === 'run') { const m = (e.L * (1 - span)) / 2, kr = kitOn(d) && balconyRail(d, e, m, e.L - m, y, depth, rail, rh, e.i * 64 + f); G.balcony(d.mb, e.ax + e.ux * m, e.az + e.uz * m, e.bx - e.ux * m, e.bz - e.uz * m, e.nx, e.nz, y, depth, slabPal, railPal, kr ? 'none' : rail, rh, at.seed8);
        if (s.glaze !== undefined) { const gl = d.val(s.glaze), nb = Math.max(1, Math.round(e.L / 3)); for (let k = 0; k < nb; k++) if (R(d, e.i * 4096 + f * 16 + k, 0x9d) < gl) { const a0 = m + ((e.L - 2 * m) * k) / nb, a1 = m + ((e.L - 2 * m) * (k + 1)) / nb;   // an enclosed balcony: a glazed front (windows on the glass palette)
          G.wallQ(d.mb, e.ax + e.ux * a0 + e.nx * (depth + 0.04), e.az + e.uz * a0 + e.nz * (depth + 0.04), e.ax + e.ux * a1 + e.nx * (depth + 0.04), e.az + e.uz * a1 + e.nz * (depth + 0.04), y, y + fl.fh - 0.2, inf(KIND.wall, 2, at.seed8, 60, 150), 1, 0, 1); } }
        if (s.plants !== undefined) { const pc = d.val(s.plants); for (let k = 0; k < 1; k++) if (R(d, e.i * 4096 + f * 16 + k, 0x9a) < pc) { const c = e.L * (0.1 + 0.8 * R(d, e.i * 4096 + f * 16 + k, 0x9b)); G.tree(d.mb, 'bush', e.ax + e.ux * c + e.nx * depth * 0.6, e.az + e.uz * c + e.nz * depth * 0.6, 0.42 + 0.25 * R(d, f, 0x9c + k), plain(0, at.seed8), roofI(9, at.seed8)); } } }
      else {
        const bl = e.L / e.bays, ev = Math.max(1, Math.round(d.val(s.everyBay ?? 1))), ph = d.val(s.phase ?? 0), fillW = d.val(s.fill ?? 0.62);
        if (at.old && mode === 'juliet') continue;                                                     // the old town's windows stop above the floor: no Juliet rails; a balcony sits under its own opening
        const oq = at.old ? oldOpenings(d, e, d.prism.y0, f) : null;
        for (let k = 0; k < e.bays; k++) { if ((k + ph) % ev) continue; if (chance < 1 && R(d, e.i * 4096 + f * 64 + k, 0x92) > chance) continue; if (oq && oq[k].cell.none) continue; const c = oq ? oq[k].c : (k + 0.5) * bl, w = oq ? Math.min(bl * fillW, oq[k].w + 0.5) : bl * fillW, rl = mode === 'juliet' ? 'iron' : rail, dp = mode === 'juliet' ? 0.2 : depth, kr = kitOn(d) && balconyRail(d, e, c - w / 2, c + w / 2, y, dp, rl, rh, e.i * 4096 + f * 64 + k);
          G.balcony(d.mb, e.ax + e.ux * (c - w / 2), e.az + e.uz * (c - w / 2), e.ax + e.ux * (c + w / 2), e.az + e.uz * (c + w / 2), e.nx, e.nz, y, dp, slabPal, railPal, kr ? 'none' : rl, rh, at.seed8); }
      }
    }
  }
}
export function bay(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [0, 1]), w = d.val(s.w ?? 2.3), depth = d.val(s.depth ?? 0.8), pal = d.val(s.pal ?? 7), lid = d.val(s.lid ?? at.palette), ev = Math.max(1, Math.round(d.val(s.every ?? 2))), ph = d.val(s.phase ?? 0);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    const bl = e.L / e.bays; if (bl < w * 0.9) continue;
    for (let k = 0; k < e.bays; k++) { if ((k + ph) % ev) continue; if (s.chance !== undefined && R(d, e.i * 64 + k, 0x93) > d.val(s.chance)) continue;
      G.bayWindow(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (k + 0.5) / e.bays, Math.min(w, bl * 0.9), depth, fl.y0 + fl.f0 * fl.fh + 0.05, fl.y0 + (fl.f1 + 1) * fl.fh - 0.08, fl.fh, pal, lid, G_BAY, G_FL, at.seed8, s.canted !== false); }
  }
}
const G_BAY = 60, G_FL = 150;   // bay and floor codes for the windows of a bay (about 2.9 m x 3.1 m cells)
export function shutters(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [0, -1]), col = d.val(s.col ?? COL.green), w = d.val(s.w ?? 0.34), chance = s.chance !== undefined ? d.val(s.chance) : 1, winH = d.val(s.h ?? 0.46) * fl.fh, sill = d.val(s.sill ?? 0.3) * fl.fh, half = d.val(s.half ?? 0.28);
  const ground = d.at.fOff ? 0 : 1;
  if (at.old) { oldShutters(d, s, fl, col, chance); return; }
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    const bl = e.L / e.bays;
    for (let f = fl.f0 + (s.skipGround && !at.fOff ? 1 : 0); f <= fl.f1; f++) {
      for (let k = 0; k < e.bays; k++) { if (chance < 1 && R(d, e.i * 4096 + f * 64 + k, 0x94) > chance) continue; const c = (k + 0.5) * bl, y0 = fl.y0 + f * fl.fh + (f === 0 && ground ? 0.42 : sill), y1 = y0 + (f === 0 && ground ? fl.fh * 0.68 : winH), off = bl * half + w / 2 + 0.04;
        if (!shutterFit(d, e, c, y0, y1 - y0, 2 * off - w, w, col, { k: e.i * 4096 + f * 64 + k })) for (const sg of [-1, 1]) G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (c + sg * off) / e.L, w, y0, y1, col, 0.05, at.seed8); }
    }
  }
}
/** The old town's shutters (at.old): on the shader's own openings, never on the ground floor; closed over the window, open beside it, or one leaf left (Siena: many closed, faded by the house's age). */
function oldShutters(d, s, fl, col, chance) {
  const at = d.at;
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) for (let f = fl.f0; f <= fl.f1; f++) for (const q of oldOpenings(d, e, d.prism.y0, f)) {
    if (q.cell.kind !== 'window') continue; const k = e.i * 4096 + f * 64 + q.k; if (chance < 1 && R(d, k, 0x94) > chance) continue;
    const r = R(d, k, 0x98), leaf = q.w / 2 + 0.02, h = q.cell.arch ? q.h - q.w / 2 : q.h, closed = r < 0.4, one = r >= 0.85, side = R(d, k, 0x99) < 0.5 ? -1 : 1;
    const c = one ? q.c + side * (q.w / 2 + leaf / 2 + 0.03) : q.c, gap = closed ? 0 : q.w + 0.06;
    if (shutterFit(d, e, c, q.y0, h, gap, leaf, col, { k, params: { pair: one ? 1 : 2, side: side < 0 ? 'left' : 'right', ...(closed ? { open: 0 } : {}) } })) continue;
    if (closed) G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, q.c / e.L, q.w, q.y0, q.y0 + h, col, 0.05, at.seed8);
    else for (const sg of one ? [side] : [-1, 1]) G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (q.c + sg * (q.w / 2 + leaf / 2 + 0.03)) / e.L, leaf, q.y0, q.y0 + h, col, 0.05, at.seed8);
  }
}
/** Dark window patches on plain walls (vernacular styles: no shader windows). */
export function windows(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [0, -1]), w = d.val(s.w ?? 0.8), h = d.val(s.h ?? 1.2), sill = d.val(s.sill ?? 0.9), chance = d.val(s.chance ?? 0.7), col = d.val(s.col ?? COL.dark), shut = s.shutter !== undefined ? d.val(s.shutter) : -1, sch = d.val(s.shutterChance ?? 1);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'all')) {
    const bl = e.L / e.bays;
    for (let f = fl.f0; f <= fl.f1; f++) for (let k = 0; k < e.bays; k++) {
      if (R(d, e.i * 4096 + f * 64 + k, 0x95) > chance) continue; const c = (k + 0.5) * bl, y0 = fl.y0 + f * fl.fh + sill, y1 = y0 + h; if (y1 > fl.y0 + (f + 1) * fl.fh - 0.2) continue;
      G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (c) / e.L, w, y0, y1, col, 0.03, at.seed8);
      windowFit(d, e, c, y0, w, h, { frame: shut >= 0 ? shut : COL.white, surround: shut >= 0 ? 0.03 : 0.07, k: e.i * 4096 + f * 64 + k });
      if (shut >= 0 && R(d, e.i * 4096 + f * 64 + k, 0x96) < sch && !shutterFit(d, e, c, y0, h, w + 0.05, 0.36, shut, { k: e.i * 4096 + f * 64 + k })) for (const sg of [-1, 1]) G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (c + sg * (w / 2 + 0.2)) / e.L, 0.36, y0, y1, shut, 0.045, at.seed8);
    }
  }
}
export function door(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, e = mainFront(d, d.prism.poly); if (!e) return; const w = d.val(s.w ?? 1.0), h = d.val(s.h ?? 2.15), col = d.val(s.col ?? COL.dark), y0 = d.val(s.y ?? 0) + d.prism.y0;
  let k = s.bay === undefined || s.bay === 'mid' ? Math.floor((e.bays - 1) / 2) : s.bay === 'rand' ? Math.floor(R(d, 1, 0x97) * e.bays) : d.val(s.bay); k = clamp(Math.round(k), 0, e.bays - 1);
  if (at.old && d.prism.y0 < 0.6) {                                                                  // the old town: one arched door with voussoirs in the shader's own arch (old-facade.js), stone round a rich house's door
    const q = oldDoorBay(d, e, d.prism.y0), bl = e.L / e.bays, dw = q.cell.kind === 'door-arch' ? q.w : Math.min(1.4, bl * 0.5), dh = q.cell.kind === 'door-arch' ? q.h : Math.min(2.9, at.floorH * 0.78), rich = (at.wealth ?? 0.5) > 0.6;
    if (!doorFit(d, e, q.c, d.prism.y0, dw, dh, col, { k: 1, pal: rich ? 6 : 0, params: { arch: 1, voussoirs: 1, surround: rich ? 0.26 : 0.2, fanlight: 0, step: rich ? 0.12 : 0 } })) G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, q.c / e.L, dw, d.prism.y0, d.prism.y0 + dh, col, 0.07, at.seed8);
    at.doorBay = q.k; at.doorEdge = e; return;
  }
  if (kitOn(d)) { doorFit(d, e, ((k + 0.5) / e.bays) * e.L, y0, w, h, col, { surround: s.surround !== undefined, k: 1 }); at.doorBay = k; at.doorEdge = e; return; }      // the kit's door, its case and surround, instead of the flat patches
  if (s.surround !== undefined) { G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (k + 0.5) / e.bays, w + 0.7, y0, y0 + h + 0.6, d.val(s.surround), 0.04, at.seed8); if (s.plate) G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, Math.min(0.98, (k + 0.5) / e.bays + (w * 0.5 + 0.55) / e.L), 0.2, y0 + 1.5, y0 + 1.72, COL.blue, 0.08, at.seed8); }      // a marble surround and the number plate
  G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (k + 0.5) / e.bays, w, y0, y0 + h, col, 0.07, at.seed8); at.doorBay = k; at.doorEdge = e;
}
export function steps(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, e = at.doorEdge ?? mainFront(d, d.prism.poly); if (!e) return; const k = at.doorBay ?? Math.floor((e.bays - 1) / 2), rise = d.val(s.rise ?? 0.9), run = d.val(s.run ?? 1.4), w = d.val(s.w ?? 1.5), pal = d.val(s.pal ?? at.palette), c = ((k + 0.5) / e.bays) * e.L;
  // a flight of steps is a ramp with a cheek on each side from the street up to the door (10 vertices)
  G.stairAlong(d.mb, e.ax + e.ux * (c - w / 2) + e.nx * run, e.az + e.uz * (c - w / 2) + e.nz * run, -e.nx, -e.nz, e.ux, e.uz, run, rise, w, 0, 0.15, plain(pal, at.seed8), true);
}
export function porch(d, s) {
  if (d.lod >= 1 || !d.prism || (s.chance !== undefined && R(d, 3, 0xa7) > d.val(s.chance))) return; const at = d.at, e = at.doorEdge ?? mainFront(d, d.prism.poly); if (!e) return; const k = at.doorBay ?? Math.floor((e.bays - 1) / 2), c = ((k + 0.5) / e.bays) * e.L, w = Math.min(d.val(s.w ?? 3.2), e.L - 0.6), depth = d.val(s.depth ?? 1.8), h = d.val(s.h ?? 2.7), raise = d.val(s.raise ?? 0.5), cp = d.val(s.colPal ?? 7), rp = d.val(s.roofPal ?? at.palette), y0 = 0.15;
  const mx = e.ax + e.ux * c, mz = e.az + e.uz * c, pi = plain(cp, at.seed8);
  G.obox(d.mb, mx + e.nx * depth / 2, mz + e.nz * depth / 2, e.ux, e.uz, w / 2, depth / 2, y0, y0 + raise, pi);                                // the deck
  for (const sg of [-1, 1]) for (const dd of [depth - 0.15]) G.obox(d.mb, mx + e.ux * sg * (w / 2 - 0.12) + e.nx * dd, mz + e.uz * sg * (w / 2 - 0.12) + e.nz * dd, e.ux, e.uz, 0.07, 0.07, y0 + raise, y0 + h, pi);
  G.quad(d.mb, [[mx - e.ux * w / 2, y0 + h + 0.1, mz - e.uz * w / 2], [mx + e.ux * w / 2, y0 + h + 0.1, mz + e.uz * w / 2], [mx + e.ux * w / 2 + e.nx * (depth + 0.25), y0 + h - 0.1, mz + e.uz * w / 2 + e.nz * (depth + 0.25)], [mx - e.ux * w / 2 + e.nx * (depth + 0.25), y0 + h - 0.1, mz - e.uz * w / 2 + e.nz * (depth + 0.25)]], 'up', s.tile ? matInfo(d, 'tile') : roofI(0, at.seed8));
  void rp;
}
export function awnings(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [1, -1]), col = s.col, depth = d.val(s.depth ?? 1.1), chance = s.chance !== undefined ? d.val(s.chance) : 1, fill = d.val(s.fill ?? 0.78);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    const bl = e.L / e.bays;
    for (let f = fl.f0; f <= fl.f1; f += fl.step) for (let k = 0; k < e.bays; k++) {
      if (chance < 1 && R(d, e.i * 4096 + f * 64 + k, 0x98) > chance) continue; const c = (k + 0.5) * bl, w = bl * fill, y = fl.y0 + (f + 1) * fl.fh - 0.3, cc = s.cols ? pickOf(d, s.cols, 3, 0x99) : col === 'rand' ? Math.floor(R(d, 3, 0x99) * 7) : col === undefined ? at.seed8 % 7 : d.val(col);
      if (kitOn(d) && awningFit(d, e, c, y, w, depth, cc, { k: e.i * 4096 + f * 64 + k, rolled: s.rolled !== undefined ? d.val(s.rolled) : 0 })) continue;
      const x0 = e.ax + e.ux * (c - w / 2), z0 = e.az + e.uz * (c - w / 2), x1 = e.ax + e.ux * (c + w / 2), z1 = e.az + e.uz * (c + w / 2);
      if (s.rolled !== undefined && R(d, e.i * 4096 + f * 64 + k, 0x9e) < d.val(s.rolled)) { G.obox(d.mb, (x0 + x1) / 2 + e.nx * 0.14, (z0 + z1) / 2 + e.nz * 0.14, e.ux, e.uz, w / 2, 0.1, y - 0.2, y, accent(cc, at.seed8), { skip: [2] }); continue; }      // rolled up: a tube under the slab
      G.quad(d.mb, [[x0, y, z0], [x1, y, z1], [x1 + e.nx * depth, y - 1.0, z1 + e.nz * depth], [x0 + e.nx * depth, y - 1.0, z0 + e.nz * depth]], 'up', accent(cc, at.seed8));
    }
  }
}
export function cornice(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, h = d.val(s.h ?? 0.35), out = d.val(s.out ?? 0.3), pal = d.val(s.pal ?? at.palette), y1 = d.prism.y1 + d.val(s.dy ?? 0), info = plain(pal, at.seed8);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'all')) G.band3(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, out, y1 - h, y1, info);
}
/** A band round the building at a floor line (a stone base, a belt course). */
export function band(d, s) { cornice(d, { ...s, dy: d.val(s.at ?? 1) * d.at.floorH - (d.prism.y1 - d.prism.y0) }); }
/* Vertical glass bands on a plain wall: one tall wall-kind panel per bay, `fill` of the bay wide, with the glass palette's windows. */
export function glassBands(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, pr = d.prism, fh = at.floorH, nF = Math.max(1, Math.round((pr.y1 - pr.y0) / fh)), f0 = d.val(s.from ?? 1), fill = d.val(s.fill ?? 0.62), pal = d.val(s.pal ?? 2), info = inf(KIND.wall, pal, at.seed8, 80, 180);
  for (const e of edgesOf(d, pr.poly, s.edges ?? 'all')) { const bl = e.L / e.bays; for (let k = 0; k < e.bays; k++) { const c = (k + 0.5) * bl, a = c - (bl * fill) / 2, b2 = c + (bl * fill) / 2, o = 0.06;
    G.wallQ(d.mb, e.ax + e.ux * a + e.nx * o, e.az + e.uz * a + e.nz * o, e.ax + e.ux * b2 + e.nx * o, e.az + e.uz * b2 + e.nz * o, pr.y0 + f0 * fh, pr.y1 - fh * 0.6, info, 1, f0, nF - 0.6); } }
}
/** Roller-shutter housings: a light box-flat above each window, per bay and floor, `chance` of them (a flat quad on the wall, 4 vertices). */
export function rollers(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [0, -1]), chance = d.val(s.chance ?? 0.4), col = d.val(s.col ?? COL.white);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) { const bl = e.L / e.bays; for (let f = fl.f0; f <= fl.f1; f++) for (let k = 0; k < e.bays; k++) { if (R(d, e.i * 4096 + f * 64 + k, 0xa8) > chance) continue; const y0 = fl.y0 + f * fl.fh + fl.fh * 0.78;
    G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, ((k + 0.5) * bl) / e.L, bl * 0.5, y0, y0 + fl.fh * 0.13, col, 0.05, at.seed8); } }
}
/** A dark glass band across the top of the last prism (the glass-block clerestory over a stoa shopfront): wall-kind panels on the glass palette from y0 to y1 (shares of the floor height). */
export function clerestory(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, pr = d.prism, fh = at.floorH, info = inf(KIND.wall, d.val(s.pal ?? 2), at.seed8, 60, 150), a = d.val(s.y0 ?? 0.6), b = d.val(s.y1 ?? 0.97);
  for (const e of edgesOf(d, pr.poly, s.edges ?? 'front')) G.wallQ(d.mb, e.ax + e.nx * 0.06, e.az + e.nz * 0.06, e.bx + e.nx * 0.06, e.bz + e.nz * 0.06, pr.y0 + fh * a, pr.y0 + fh * b, info, Math.max(1, Math.round(e.L / 1.2)), 0, 1);
}
export function signs(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [1, -1]), cols = s.cols ?? [0, 1, 2, 3, 4, 6], chance = d.val(s.chance ?? 0.5), w = d.val(s.w ?? 0.5), h = d.val(s.h ?? 2.2), mode = s.mode ?? 'blade';
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    for (let f = fl.f0; f <= fl.f1; f++) {
      if (R(d, e.i * 64 + f, 0xa1) > chance) continue; const side = R(d, f, 0xa2) < 0.5 ? 0.12 : 0.88, col = pickOf(d, cols, e.i * 64 + f, 0xa3), y0 = fl.y0 + f * fl.fh + (s.at !== undefined ? d.val(s.at) : 0.5), mx = e.ax + e.ux * e.L * side, mz = e.az + e.uz * e.L * side;
      if (mode === 'wall') { const wl = d.val(s.w ?? 5), hl = d.val(s.h ?? 3.2), t = 0.5, y1 = fl.y0 + f * fl.fh + 1.0; if (e.L > wl + 1) G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, 0.5 + 0.0 * t, wl, y1, y1 + hl, col, 0.04, at.seed8); continue; }
      if (mode === 'blade') { if (!signFit(d, e, e.L * side, y0 + 0.7, 0.5, 0.5, col, { k: e.i * 64 + f })) G.obox(d.mb, mx + e.nx * 0.45, mz + e.nz * 0.45, e.nx, e.nz, 0.45, 0.06, y0, y0 + Math.min(h, fl.fh * 1.1), accent(col, at.seed8)); }
      else G.patch(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, side, w * 2, y0, y0 + Math.min(h, fl.fh * 0.6), col, 0.07, at.seed8);
    }
  }
}
export function acunits(d, s) {
  if (d.lod >= 1 || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [1, -1]), chance = d.val(s.chance ?? 0.3), info = plain(d.val(s.pal ?? 1), at.seed8), out = d.val(s.out ?? 0.2), dy = d.val(s.y ?? 0.4);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    const bl = e.L / e.bays;
    for (let f = fl.f0; f <= fl.f1; f++) for (let k = 0; k < e.bays; k++) { if (R(d, e.i * 4096 + f * 64 + k, 0xa4) > chance) continue; const c = (k + 0.5) * bl + bl * 0.34, y0 = fl.y0 + f * fl.fh + dy;
      if (!acFit(d, e, c, y0, { k: e.i * 4096 + f * 64 + k, pal: d.val(s.pal ?? 7) })) G.obox(d.mb, e.ax + e.ux * c + e.nx * out, e.az + e.uz * c + e.nz * out, e.ux, e.uz, 0.4, 0.18, y0, y0 + 0.45, info, { skip: [2] }); }
  }
}
/** An outside stair climbing a side wall (Greek islands, old towns, favelas): `rise` metres over `len`, on an edge chosen by hash among the non-street ones (or 'front'). */
export function stair(d, s) {
  if (d.lod >= 1 || !d.prism || (s.chance !== undefined && R(d, 8, 0xa6) > d.val(s.chance))) return; const at = d.at, es = edgesOf(d, d.prism.poly, s.edges ?? 'rest').filter((e) => e.L > 4); if (!es.length) return;
  const e = es[Math.floor(R(d, 7, 0xa5) * es.length)], rise = Math.min(d.val(s.rise ?? at.floorH), d.prism.y1 - d.prism.y0 - 0.3), len = d.val(s.len ?? 4.4), w = d.val(s.w ?? 1.0), start = d.val(s.at ?? 0.15), x0 = e.ax + e.ux * Math.min(e.L * start, e.L - len - 0.3), z0 = e.az + e.uz * Math.min(e.L * start, e.L - len - 0.3);
  G.stairAlong(d.mb, x0, z0, e.ux, e.uz, e.nx, e.nz, len, rise, w, Math.max(5, Math.round(len / 0.45)), 0.1, plain(d.val(s.pal ?? at.palette), at.seed8), s.rail ? plain(5, at.seed8) : null);
  G.obox(d.mb, x0 + e.ux * len + e.nx * w / 2 + e.ux * 0.6, z0 + e.uz * len + e.nz * w / 2 + e.uz * 0.6, e.ux, e.uz, 0.7, w / 2, rise + 0.1 - 0.12, rise + 0.1, plain(d.val(s.pal ?? at.palette), at.seed8));
}
/** Piers along the street edges of the last prism's footprint (an arcade or pilotis): `spacing` m apart, w square, as tall as the prism. */
export function piers(d, s) {
  if (d.lod >= 1) return; const at = d.at, pr = d.prism; if (!pr) return; const w = d.val(s.w ?? 0.5), pal = d.val(s.pal ?? at.palette), info = plain(pal, at.seed8), sp = d.val(s.spacing ?? at.bayW * 1.5), h0 = pr.y0, h1 = pr.y1 - (s.under ?? 0.0), round = s.round;
  const arch = !!d.val(s.arch ?? 0);
  for (const e of edgesOf(d, pr.poly, s.edges ?? 'front')) {
    const off = s.off ?? 0, L = e.L + (arch ? 2 * off : 0), sx = arch ? e.ax - e.ux * off : e.ax, sz = arch ? e.az - e.uz * off : e.az, n = Math.max(1, Math.round(L / sp));      // an arcade runs on to the corners of the line it stands on
    for (let k = 0; k <= n; k++) { const c = (k / n) * L, x = sx + e.ux * c + e.nx * off, z = sz + e.uz * c + e.nz * off; if (round) d.mb.cyl(x, z, w / 2, w / 2, h0, h1, 7, info); else G.obox(d.mb, x, z, e.ux, e.uz, w / 2, w / 2, h0, h1, info); }
    if (arch) {                                                                       // the old town's arcade: a round arch of stone between each pair of piers, an impost under its spring, the spandrel up to the floor above
      for (let k = 0; k < n; k++) {
        const c0 = (k / n) * L + w / 2, c1 = ((k + 1) / n) * L - w / 2, a = (c1 - c0) / 2; if (a < 0.4) continue; const top = h1 - 0.15, ry = Math.min(a, Math.max(0.5, top - h0 - 2.0)), ys = top - ry - 0.05;
        G.archSpan(d.mb, sx, sz, e.ux, e.uz, e.nx, e.nz, off, w, c0, c1, ys, ry, h1, info);
        for (const cc of [c0 - w / 2, c1 + w / 2]) G.obox(d.mb, sx + e.ux * cc + e.nx * off, sz + e.uz * cc + e.nz * off, e.ux, e.uz, w / 2 + 0.07, w / 2 + 0.07, ys - 0.16, ys, info);
      }
      G.bar(d.mb, sx, sz, sx + e.ux * L, sz + e.uz * L, e.nx, e.nz, off + 0.04, w + 0.08, h1 - 0.15, h1, info);
    }
  }
  if (s.beam !== false && !arch) for (const e of edgesOf(d, pr.poly, s.edges ?? 'front')) G.bar(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, (s.off ?? 0), w * 0.9, h1 - 0.45, h1, info);
}
export function soffit(d, s) { if (!d.poly || d.lod >= 1) return; G.capDown(d.mb, d.poly.p, d.y, d.info(KIND.plain, d.val(s.pal ?? d.at.palette))); }

// ---------------------------------------------------------------- roof features
const roofPos = (d, u, v) => { const rf = d.rf; return rf && rf.F ? { p: rf.F.P(u * rf.F.hu, v * rf.F.hv, 0), y: G.roofY(rf, u * rf.F.hu, v * rf.F.hv) } : null; };
export function chimney(d, s) {
  if (d.lod >= 1 || !d.rf) return; const at = d.at, rf = d.rf, n = Math.round(d.val(s.n ?? 2)), w = d.val(s.w ?? 0.6), h = d.val(s.h ?? 1.1), pots = Math.round(d.val(s.pots ?? 0)), brick = plain(d.val(s.pal ?? 0), at.seed8), cap = plain(d.val(s.cap ?? 1), at.seed8), potI = plain(d.val(s.potPal ?? 0), at.seed8);
  if (!rf.F) { const ob = obb(d.top.poly.p); for (let k = 0; k < n; k++) { const u = (R(d, k, 0xb1) * 2 - 1) * (ob.hu - 1.5), v = (R(d, k, 0xb2) * 2 - 1) * (ob.hv - 1.2); if (!pointIn(d.top.poly.p, ob.cx + ob.ux * u + ob.vx * v, ob.cz + ob.uz * u + ob.vz * v)) continue; G.chimney(d.mb, ob.cx + ob.ux * u + ob.vx * v, ob.cz + ob.uz * u + ob.vz * v, ob.ux, ob.uz, w, w * 0.8, rf.y, rf.y + h, brick, cap, pots, potI); } return; }
  const at2 = s.at === 'party' ? [[-0.93, 0], [0.93, 0]] : s.at === 'ridge' ? Array.from({ length: n }, (_, k) => [-0.8 + (1.6 * k) / Math.max(1, n - 1), 0]) : s.at ?? [[-0.8, 0.0], [0.8, 0.0]];
  for (let k = 0; k < Math.min(n, at2.length); k++) {
    if (s.chance !== undefined && R(d, k, 0xb3) > d.val(s.chance)) continue; const [u, v] = at2[k], q = roofPos(d, u, v); if (!q) continue; const ridgeY = rf.y + rf.rise;
    const top = Math.max(q.y + h, ridgeY + h * 0.6);
    if (s.kind === 'tuscan') G.capChimney(d.mb, q.p[0], q.p[2], rf.F.ux, rf.F.uz, w, w * 0.8, q.y - 0.5, top, brick, matInfo(d, 'terracotta'), accent(COL.dark, at.seed8));
    else G.chimney(d.mb, q.p[0], q.p[2], rf.F.ux, rf.F.uz, w, w * 0.8, q.y - 0.5, top, brick, cap, pots, potI);
  }
}
// ---------------------------------------------------------------- roof structures of the old town: an altana (a roof loggia) or a colombaia (a dovecote tower), at one end of the ridge (the chimneys keep to the other end), one or the other on a share of the houses (chance, per house). Each stands from below the roof surface at its low edge, so it meets any pitch.
const roofLow = (d, u, hu, hv) => { const rf = d.rf; let y = 1e9; for (const a of [-1, 1]) for (const b of [-1, 1]) y = Math.min(y, G.roofY(rf, u + a * hu, b * hv)); return y; };
const pitchedRoof = (d) => d.lod < 1 && d.rf && d.rf.F && ['gable', 'hip'].includes(d.rf.type);
/** a roof loggia: a walled base over the ridge, four brick piers (six on a long one) with a parapet between, a little hip roof of the house's tiles with a timber ceiling */
export function altana(d, s) {
  if (!pitchedRoof(d) || R(d, 1, 0xa7) > d.val(s.chance ?? 0.15)) return; const at = d.at, rf = d.rf, F = rf.F, hu = Math.min(F.hu * 0.4, 2.2), hv = Math.min(F.hv * 0.6, 1.9); if (hu < 0.9 || hv < 0.8) return;
  const u0 = -(F.hu - hu - 0.35), yR = rf.y + rf.rise, yF = yR + 0.25, H = d.val(s.h ?? 2.3), wall = plain(d.val(s.pal ?? at.palette), at.seed8), brick = plain(0, at.seed8), pw = 0.16, c = F.P(u0, 0, 0);
  G.obox(d.mb, c[0], c[2], F.ux, F.uz, hu, hv, roofLow(d, u0, hu, hv) - 0.1, yF, wall);
  if (R(d, 4, 0xaa) < d.val(s.open ?? 0)) {                                         // an open roof terrace: the walled base and a parapet round it, no loggia, a paved floor
    G.quad(d.mb, [F.P(u0 - hu, -hv, yF + 0.01), F.P(u0 + hu, -hv, yF + 0.01), F.P(u0 + hu, hv, yF + 0.01), F.P(u0 - hu, hv, yF + 0.01)], 'up', G.roofI(8, at.seed8));
    for (const b of [-1, 1]) { const p = F.P(u0, b * (hv - 0.06), 0); G.obox(d.mb, p[0], p[2], F.ux, F.uz, hu, 0.06, yF, yF + 0.95, wall); }
    for (const a of [-1, 1]) { const p = F.P(u0 + a * (hu - 0.06), 0, 0); G.obox(d.mb, p[0], p[2], F.ux, F.uz, 0.06, hv - 0.12, yF, yF + 0.95, wall); }
    d.roofUsed = -1; return;
  }
  const cols = hu > 1.5 ? [-1, 0, 1] : [-1, 1];
  for (const a of cols) for (const b of [-1, 1]) { const p = F.P(u0 + a * (hu - pw), b * (hv - pw), 0); G.obox(d.mb, p[0], p[2], F.ux, F.uz, pw, pw, yF, yF + H, brick); }
  for (const b of [-1, 1]) { const p = F.P(u0, b * (hv - pw), 0); G.obox(d.mb, p[0], p[2], F.ux, F.uz, hu - pw, 0.09, yF, yF + 0.85, wall); }
  for (const a of [-1, 1]) { const p = F.P(u0 + a * (hu - pw), 0, 0); G.obox(d.mb, p[0], p[2], F.ux, F.uz, 0.09, hv - pw, yF, yF + (a < 0 ? H : 0.85), wall); }      // the end toward the hip is walled to the roof
  const F2 = { ...F, cx: c[0], cz: c[2], hu, hv }; F2.P = (u, v, y) => [F2.cx + F2.ux * u + F2.vx * v, y, F2.cz + F2.uz * u + F2.vz * v];
  if (hv > hu) { F2.ux = F.vx; F2.uz = F.vz; F2.vx = -F.ux; F2.vz = -F.uz; F2.hu = hv; F2.hv = hu; }
  G.quad(d.mb, [F2.P(-F2.hu - 0.3, -F2.hv - 0.3, yF + H), F2.P(F2.hu + 0.3, -F2.hv - 0.3, yF + H), F2.P(F2.hu + 0.3, F2.hv + 0.3, yF + H), F2.P(-F2.hu - 0.3, F2.hv + 0.3, yF + H)], 'down', plain(5, at.seed8));
  G.hip(d.mb, F2, yF + H, Math.min(F2.hv * 0.42, 0.9), 0.3, matInfo(d, s.mat ?? 'tile'));
  d.roofUsed = -1;
}
/** a dovecote tower (colombaia): a square shaft rising through the roof, a string course, rows of small dark flight holes on every face, a pyramid of the house's tiles */
export function dovecote(d, s) {
  if (!pitchedRoof(d) || d.roofUsed === -1 || R(d, 2, 0xa8) > d.val(s.chance ?? 0.08)) return; const at = d.at, rf = d.rf, F = rf.F, a = Math.min(d.val(s.w ?? 2.6), F.hu * 0.8, F.hv * 1.2) / 2; if (a < 0.8) return;
  const u0 = -(F.hu - a - 0.4), yR = rf.y + rf.rise, yT = yR + d.val(s.h ?? 2.6), wall = plain(d.val(s.pal ?? at.palette), at.seed8), stone = plain(6, at.seed8), hole = accent(COL.dark, at.seed8), c = F.P(u0, 0, 0);
  G.obox(d.mb, c[0], c[2], F.ux, F.uz, a, a, roofLow(d, u0, a, a) - 0.1, yT, wall);
  G.obox(d.mb, c[0], c[2], F.ux, F.uz, a + 0.07, a + 0.07, yT - 1.25, yT - 1.1, stone);
  const n = Math.max(2, Math.floor((2 * a - 0.3) / 0.36));
  for (const [nu, nv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let row = 0; row < 2; row++) for (let k = 0; k < n; k++) {
    const t = -a + 0.15 + ((2 * a - 0.3) * (k + 0.5)) / n, u = nu ? nu * (a + 0.01) : t, v = nv ? nv * (a + 0.01) : t, p = F.P(u0 + u, v, 0), y = yT - 0.95 + row * 0.42;
    G.obox(d.mb, p[0], p[2], F.ux, F.uz, nu ? 0.02 : 0.07, nv ? 0.02 : 0.07, y, y + 0.24, hole);
  }
  G.obox(d.mb, c[0], c[2], F.ux, F.uz, a + 0.1, a + 0.1, yT, yT + 0.12, stone);
  const F2 = { ...F, cx: c[0], cz: c[2], hu: a + 0.1, hv: a + 0.1 }; F2.P = (u, v, y) => [F2.cx + F2.ux * u + F2.vx * v, y, F2.cz + F2.uz * u + F2.vz * v];
  G.hip(d.mb, F2, yT + 0.12, a * 0.7, 0.3, matInfo(d, s.mat ?? 'tile'));
}
/* skylights: n small dark glass lights lying on the slopes, a few centimetres proud, away from the hips and the ridge; one house in `chance` has them */
export function skylights(d, s) {
  if (!pitchedRoof(d) || R(d, 5, 0xab) > d.val(s.chance ?? 0.3)) return; const rf = d.rf, F = rf.F, n = Math.round(d.val(s.n ?? 1 + R(d, 6, 0xac) * 2)), hw = 0.3, hl = 0.4, glass = accent(COL.dark, d.at.seed8);
  for (let k = 0; k < n; k++) {
    const u = (R(d, 10 + k, 0xad) - 0.5) * 2 * Math.max(0, F.hu - F.hv * 0.6 - 0.8), sg = R(d, 20 + k, 0xae) < 0.5 ? -1 : 1, v = sg * F.hv * (0.35 + 0.25 * R(d, 30 + k, 0xaf)); if (F.hv < 2) return;
    const at = (du, dv) => { const p = F.P(u + du, v + dv, 0); return [p[0], G.roofY(rf, u + du, v + dv) + 0.06, p[2]]; };
    G.quad(d.mb, [at(-hw, -hl), at(hw, -hl), at(hw, hl), at(-hw, hl)], 'up', glass);
  }
}
export function dormers(d, s) {
  if (d.lod >= 1 || !d.rf || !d.rf.F || (d.rf.type !== 'gable' && d.rf.type !== 'mansard' && d.rf.type !== 'hip')) return; const at = d.at, rf = d.rf, F = rf.F, n = Math.round(d.val(s.n ?? 2)); if (n <= 0) return;
  const w = d.val(s.w ?? 1.1), h = d.val(s.h ?? 1.5), glass = d.val(s.glass ?? 2), wall = d.val(s.wall ?? at.palette), sides = s.side === 'both' ? [-1, 1] : [rf.dirV ?? 1], iR = matInfo(d, s.mat);
  for (const sg of sides) for (let k = 0; k < n; k++) {
    const u = (-0.75 + (1.5 * (k + 0.5)) / n) * F.hu * (rf.type === 'hip' ? 0.8 : 1); if (Math.abs(u) > F.hu - w) continue;
    if (rf.type === 'mansard') { const v0 = sg * (F.hv - rf.run * 0.45 + 0.1), yb = rf.y + rf.h1 * 0.4, sl = rf.h1 / rf.run; G.dormer(d.mb, F, u, v0, sg, w, h, yb, sl, glass, wall, iR, at.seed8); }
    else { const sl = rf.rise / F.hv, v0 = sg * F.hv * 0.55, yb = rf.y + rf.rise * 0.45; G.dormer(d.mb, F, u, v0, sg, w, h, yb, sl, glass, wall, iR, at.seed8); }
  }
}
/** Things on a flat roof: kind tank (wood | poly), solar (heater), hvac, antenna, dome, minaret, rebar. Placed inside the top polygon, clear of its edge. */
export function rooftop(d, s) {
  if (d.lod >= 1 || !d.top) return; const at = d.at, poly = d.top.poly, A = area(poly.p), per = s.per !== undefined ? d.val(s.per) : 0, n = Math.min(s.max ?? 8, s.n !== undefined ? Math.round(d.val(s.n)) : Math.floor(A / per)); if (n <= 0) return;
  const ob = obb(poly.p), y = d.top.y, kind = s.kind, m = s.margin ?? 1.4, ps = kind === 'solar' ? 2.2 : kind === 'dome' ? d.val(s.r ?? 2) + 0.8 : (s.r ?? 1.5) + 0.6; let placed = 0;
  for (let k = 0; k < n * 3 && placed < n; k++) {
    const u = (R(d, k, 0xc1) * 2 - 1) * (ob.hu - m - ps * 0.5), v = (R(d, k, 0xc2) * 2 - 1) * (ob.hv - m - ps * 0.5), x = ob.cx + ob.ux * u + ob.vx * v, z = ob.cz + ob.uz * u + ob.vz * v; let ok = true;
    for (const [qx, qz] of [[-ps, -ps], [ps, -ps], [ps, ps], [-ps, ps]]) if (!pointIn(poly.p, x + qx, z + qz)) { ok = false; break; } if (!ok) continue; placed++;
    const sd = at.seed8;
    switch (kind) {
      case 'tank': { const tk = d.val(s.tank ?? 'poly'); if (tk === 'wood') G.woodTank(d.mb, x, z, y, 1.35, 3.0, plain(d.val(s.pal ?? 0), sd), accent(COL.dark, sd)); else G.polyTank(d.mb, x, z, y, 0.7 + R(d, k, 0xc3) * 0.3, 1.0 + R(d, k, 0xc4) * 0.5, accent(d.val(s.col ?? COL.blue), sd)); break; }
      case 'solar': G.solarHeater(d.mb, x, z, y, ob.vx, ob.vz, 0, plain(7, sd)); break;
      case 'dome': G.dome(d.mb, x, y + 0.4, z, d.val(s.r ?? 2), s.blue ? accent(COL.blue, sd) : plain(d.val(s.pal ?? 7), sd), s.spike ?? 0.8); break;
      case 'minaret': G.tower(d.mb, x, z, 0.5, 0.4, y, y + d.val(s.h ?? 10), plain(d.val(s.pal ?? 7), sd), plain(d.val(s.cap ?? 6), sd)); break;
      case 'antenna': d.mb.cyl(x, z, 0.04, 0.025, y, y + 4 + R(d, k, 0xc5) * 4, 4, accent(COL.dark, sd)); G.obox(d.mb, x, z, 1, 0, 0.9, 0.03, y + 3, y + 3.06, accent(COL.dark, sd)); break;
      case 'spire': { G.obox(d.mb, x, z, ob.ux, ob.uz, 1.7, 1.7, y, y + d.val(s.h ?? 9), plain(d.val(s.pal ?? 6), sd)); d.mb.cyl(x, z, 2.5, 0.05, y + d.val(s.h ?? 9), y + d.val(s.h ?? 9) + 5, 4, accent(COL.dark, sd)); break; }
      case 'billboard': { const wb = d.val(s.w ?? 8), hb = d.val(s.h ?? 3), cc = pickOf(d, s.cols ?? [0, 1, 3, 6], k, 0xc7); for (const sg of [-1, 1]) G.obox(d.mb, x + ob.ux * sg * (wb / 2 - 0.4), z + ob.uz * sg * (wb / 2 - 0.4), ob.ux, ob.uz, 0.1, 0.1, y, y + 1.6 + hb, accent(COL.dark, sd)); G.obox(d.mb, x, z, ob.ux, ob.uz, wb / 2, 0.12, y + 1.6, y + 1.6 + hb, accent(cc, sd), { skip: [] }); break; }
      case 'plant': { const r = 0.45 + R(d, k, 0xc8) * 0.5; d.mb.cyl(x, z, 0.34, 0.27, y, y + 0.42, 6, plain(0, sd)); d.mb.blob(x, y + 0.42 + r * 0.75, z, r, r * 0.9, r, 2, roofI(9, sd), 0, 0.4, 1); break; }
      case 'rooftree': { d.mb.cyl(x, z, 0.13, 0.08, y, y + 1.5, 4, plain(0, sd)); d.mb.blob(x, y + 2.4, z, 1.1, 1.0, 1.1, 3, roofI(9, sd), 0, 0.5, 1); break; }
      case 'cypress': d.mb.cyl(x, z, 0.5, 0.05, y, y + 3.8, 6, roofI(9, sd)); break;
      case 'flag': { d.mb.cyl(x, z, 0.05, 0.04, y, y + 4.2, 4, plain(1, sd)); const fx = ob.ux, fz = ob.uz; G.quad(d.mb, [[x, y + 3.2, z], [x + fx * 1.2, y + 3.2, z + fz * 1.2], [x + fx * 1.2, y + 4.1, z + fz * 1.2], [x, y + 4.1, z]], [ob.vx, 0, ob.vz], accent(COL.blue, sd)); G.quad(d.mb, [[x, y + 3.2, z], [x, y + 4.1, z], [x + fx * 1.2, y + 4.1, z + fz * 1.2], [x + fx * 1.2, y + 3.2, z + fz * 1.2]], [-ob.vx, 0, -ob.vz], accent(COL.blue, sd)); break; }
      case 'rebar': for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = ob.cx + ob.ux * a * (ob.hu - 0.5) + ob.vx * b * (ob.hv - 0.5), pz = ob.cz + ob.uz * a * (ob.hu - 0.5) + ob.vz * b * (ob.hv - 0.5); G.obox(d.mb, px, pz, 1, 0, 0.1, 0.1, y, y + 1.0 + R(d, k * 4 + a * 2 + b, 0xc6) * 0.9, plain(1, sd)); } return;
      default: G.obox(d.mb, x, z, ob.ux, ob.uz, 0.6, 0.5, y, y + 0.9, plain(7, sd));
    }
  }
}
/** A parapet or railing round the roof edge (a wall `h` high, `t` thick). */
export function parapet(d, s) {
  if (d.lod >= 1 || !d.top) return; const h = d.val(s.h ?? 0.9), t = d.val(s.t ?? 0.3), info = plain(d.val(s.pal ?? d.at.palette), d.at.seed8), p = d.top.poly.p, n = p.length >> 1, y = d.top.y;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue; const nx = (bz - az) / L, nz = -(bx - ax) / L;
    G.quad(d.mb, [[ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az]], [nx, 0, nz], info);                                                                  // the outer face (the wall goes on)
    G.quad(d.mb, [[ax, y + h, az], [bx, y + h, bz], [bx - nx * t, y + h, bz - nz * t], [ax - nx * t, y + h, az - nz * t]], 'up', info);                                 // the top
    G.quad(d.mb, [[ax - nx * t, y, az - nz * t], [bx - nx * t, y, bz - nz * t], [bx - nx * t, y + h, bz - nz * t], [ax - nx * t, y + h, az - nz * t]], [-nx, 0, -nz], info); }  // the inner face
}

// ---------------------------------------------------------------- the lot: yard, drive, fence, trees, wires
export function yard(d, s) {
  if (d.lod >= 1) return; const lot = d.lot, kind = s.kind ?? 'lawn'; d.mb.cap(lot.poly.p, d.val(s.y ?? 0.24), roofI(kind === 'paved' ? 8 : 9, d.at.seed8), 0, 0);
}
export function driveway(d, s) {
  if (d.lod >= 1) return; const e = mainFront(d, d.lot.poly); if (!e) return; const w = d.val(s.w ?? 3), len = Math.min(d.val(s.len ?? 8), e.L), t = d.val(s.at ?? (R(d, 1, 0xd1) < 0.5 ? 0.22 : 0.78)), c = clamp(t * e.L, w / 2 + 0.3, e.L - w / 2 - 0.3), x = e.ax + e.ux * c - e.nx * (len / 2), z = e.az + e.uz * c - e.nz * (len / 2);
  G.quad(d.mb, [[x - e.ux * w / 2 + e.nx * len / 2, 0.27, z - e.uz * w / 2 + e.nz * len / 2], [x + e.ux * w / 2 + e.nx * len / 2, 0.27, z + e.uz * w / 2 + e.nz * len / 2], [x + e.ux * w / 2 - e.nx * len / 2, 0.27, z + e.uz * w / 2 - e.nz * len / 2], [x - e.ux * w / 2 - e.nx * len / 2, 0.27, z - e.uz * w / 2 - e.nz * len / 2]], 'up', roofI(8, d.at.seed8));
}
export function fence(d, s) {
  if (d.lod >= 1) return; const at = d.at, kind = s.kind ?? 'picket', h = d.val(s.h ?? (kind === 'wall' ? 1.8 : 1.0)), w = d.val(s.w ?? (kind === 'hedge' ? 0.9 : kind === 'wall' ? 0.22 : 0.06)), gate = s.gate !== undefined ? d.val(s.gate) : 0;
  const info = kind === 'hedge' ? roofI(9, at.seed8) : kind === 'rail' ? accent(COL.dark, at.seed8) : plain(d.val(s.pal ?? 7), at.seed8), chance = s.chance !== undefined ? d.val(s.chance) : 1; if (R(d, 5, 0xd2) > chance) return;
  for (const e of edgesOf(d, d.lot.poly, s.edges ?? 'front')) {
    const off = -(w / 2 + 0.05);
    if (gate > 0 && e.tag === 1 && e.L > gate + 2) { const m = (e.L - gate) / 2; G.bar(d.mb, e.ax, e.az, e.ax + e.ux * m, e.az + e.uz * m, e.nx, e.nz, off, w, 0.2, 0.2 + h, info); G.bar(d.mb, e.bx - e.ux * m, e.bz - e.uz * m, e.bx, e.bz, e.nx, e.nz, off, w, 0.2, 0.2 + h, info); }
    else G.bar(d.mb, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, off, w, 0.2, 0.2 + h, info);
  }
}
export function trees(d, s) {
  if (d.lod >= 1) return; const at = d.at, lot = d.lot, ob = obb(lot.poly.p), n = Math.round(d.val(s.n ?? 2)), species = s.species ?? ['plane'], size = d.val(s.size ?? 1), foot = d.maxFoot ?? d.first;
  const trunk = plain(0, at.seed8), leaf = roofI(9, at.seed8); let placed = 0;
  for (let k = 0; k < n * 4 && placed < n; k++) {
    const u = (R(d, k, 0xe1) * 2 - 1) * (ob.hu - 1.2), v = (R(d, k, 0xe2) * 2 - 1) * (ob.hv - 1.2), x = ob.cx + ob.ux * u + ob.vx * v, z = ob.cz + ob.uz * u + ob.vz * v;
    if (!pointIn(lot.poly.p, x, z)) continue; const sp = pickOf(d, species, k, 0xe3), sz = size * (0.8 + R(d, k, 0xe4) * 0.5), rr = sp === 'cypress' ? 1.2 : sp === 'bush' ? 0.9 : 2.2 * sz; let ok = true;
    if (foot) for (const [qx, qz] of [[0, 0], [rr, 0], [-rr, 0], [0, rr], [0, -rr]]) if (pointIn(foot.p, x + qx, z + qz)) { ok = false; break; }
    if (!ok) continue; placed++;
    const ss = d.inst ? speciesSeed(sp, hash(at.lotId, k, 0xe5)) : null;      // a tree of a known species is an instance (the page draws the L-system tree); a shrub, or no instance list, is a few triangles
    if (ss !== null) instTree(d.inst, x, z, sz * 0.95, ss); else G.tree(d.mb, sp === 'bush' ? 'bush' : sp, x, z, sz, trunk, leaf);
  }
}
/** Utility poles and wires along the street edge of the lot, plus service drops to the facade. The wires of neighbouring lots meet at the lot corners, so they run unbroken along the street. */
export function wires(d, s) {
  if (d.lod >= 1) return; const at = d.at, e = mainFront(d, d.lot.poly); if (!e) return; const hs = s.heights ?? [6.2, 5.6, 5.0], off = d.val(s.off ?? 1.1), info = accent(COL.dark, at.seed8), pc = d.val(s.pole ?? 0.5), sag = d.val(s.sag ?? 0.35);
  const ax = e.ax + e.nx * off, az = e.az + e.nz * off, bx = e.bx + e.nx * off, bz = e.bz + e.nz * off;
  for (const hh of hs) G.wire(d.mb, [ax, hh, az], [bx, hh, bz], sag * (1 + 0.15 * hs.indexOf(hh)), info, Math.max(1, Math.min(2, Math.round(e.L / 12))));
  if (R(d, 1, 0xf1) < pc) G.pole(d.mb, ax, az, 7.2, info);
  const drops = Math.round(d.val(s.drops ?? 2));
  for (let k = 0; k < drops; k++) { const t = 0.2 + 0.6 * R(d, k, 0xf2), px = ax + (bx - ax) * t, pz = az + (bz - az) * t, wx = e.ax + e.ux * e.L * t, wz = e.az + e.uz * e.L * t; const hy = (d.height || 6) * (0.4 + 0.5 * R(d, k, 0xf3)); G.wire(d.mb, [px, hs[0], pz], [wx, Math.min(hy, hs[0] - 0.5), wz], 0.25, info, 1); }
}
/** The paved square with a fountain (a plaza lot). */
export function fountain(d, s) {
  if (d.lod >= 1) return; const lot = d.lot, ob = obb(lot.poly.p), at = d.at, pal = d.val(s.pal ?? 6), i = plain(pal, at.seed8), r = Math.min(d.val(s.r ?? 3.2), ob.hv * 0.45);
  d.mb.cyl(ob.cx, ob.cz, r, r, 0.15, 0.85, 12, i); d.mb.cyl(ob.cx, ob.cz, r * 0.95, r * 0.95, 0.85, 0.87, 12, accent(COL.blue, at.seed8)); d.mb.cyl(ob.cx, ob.cz, 0.5, 0.35, 0.85, 2.4, 8, i); d.mb.cyl(ob.cx, ob.cz, 1.3, 1.1, 2.4, 2.7, 10, i);
  if (s.obelisk) { d.mb.cyl(ob.cx, ob.cz, 0.7, 0.2, 0.2, 9, 4, i); }
}
/**
 * Rainwater pipes at the ends of the walls (kit: drainpipe, with its gutter under a pitched roof and a rainwater head under a flat one). How many: the style's own chance, scaled by the climate (wet up, hot down),
 * the wet dial and the wealth (a poor building has more bare pipes). Only the ground tier of a building has them.
 */
export function drains(d, s) {
  if (!kitOn(d) || !d.prism || d.prism.y0 > 0.6 + (d.at.fOff || 0)) return;
  const m = moodOf(d), base = s.chance !== undefined ? d.val(s.chance) : d.at.detail?.drainChance ?? 0.55, chance = clamp(base * m.drain * (1 + 0.5 * m.wet - 0.3 * m.wealth), 0, 1), pitched = !!d.roofKind && !['flat', 'slab', 'parapet', 'none'].includes(d.roofKind);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'all')) {
    if (e.L < 3) continue; const ends = e.L > 9 ? [0.35, e.L - 0.35] : [R(d, e.i, 0x71) < 0.5 ? 0.35 : e.L - 0.35];
    ends.forEach((c, j) => { if (R(d, e.i * 8 + j, 0x72) <= chance) drainFit(d, e, c, d.prism.y1 + (pitched ? 0 : 0.3), d.prism.y0, { pitched, eave: d.roofOver ?? 0.3, k: e.i * 8 + j }); });
  }
}
/**
 * Frames, sills and lintels round the facade shader's own windows (kit: window): the shader draws the glass and the room, the kit the wood and the stone in front of it, at the shader's own window rectangle
 * (0.56 of the bay wide, 0.46 of the floor high, its sill at 0.3 of the floor). Floors from / to like the other ops; the ground floor (shop fronts) and glass or modern walls are left to the shader.
 */
export function frames(d, s) {
  if (!kitOn(d) || !d.prism || (d.lastPal ?? d.at.palette) === 2 || (d.lastPal ?? d.at.palette) === 7) return;
  const at = d.at, fl = floorsOf(d, s, [0, -1]), chance = s.chance !== undefined ? d.val(s.chance) : 1, W = d.at.detail?.window ?? {}, col = colourOf(W.colour, COL.white), first = Math.round(fl.y0 / fl.fh) + (at.fOff || 0);
  if (at.old) { oldFrames(d, s, fl, chance); return; }
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    const bl = e.L / e.bays; if (bl < 1.6) continue;
    for (let f = fl.f0; f <= fl.f1; f++) {
      if (first + f < 1 && !s.ground) continue;
      for (let k = 0; k < e.bays; k++) { if (chance < 1 && R(d, e.i * 4096 + f * 64 + k, 0x73) > chance) continue; windowFit(d, e, (k + 0.5) * bl, fl.y0 + f * fl.fh + 0.3 * fl.fh, 0.56 * bl, 0.46 * fl.fh, { frame: col, surround: 0.06, k: e.i * 4096 + f * 64 + k }); }
    }
  }
}
const colourOf = (v, dflt) => (v === undefined || v === null ? dflt : v);
/**
 * The old town's openings (at.old, old-facade.js): the kit at the shader's own holes. Upper floors: a dark timber window, round-headed where the shader draws a round head, its brick voussoirs from the kit;
 * the ground floor: small barred windows, and in a shop arch an arched plank door of two leaves (the house's own door is ops.door's, on the bay oldDoorBay picks).
 */
function oldFrames(d, s, fl, chance) {
  const at = d.at, main = mainFront(d, d.prism.poly), doorK = main && d.prism.y0 < 0.6 ? oldDoorBay(d, main, d.prism.y0).k : -1;
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    if (e.L / e.bays < 1.6) continue;
    for (let f = fl.f0; f <= fl.f1; f++) for (const q of oldOpenings(d, e, d.prism.y0, f)) {
      const k = e.i * 4096 + f * 64 + q.k; if (q.cell.none || (chance < 1 && R(d, k, 0x73) > chance)) continue;
      if (q.cell.kind === 'door-arch') { if (main && e.i === main.i && q.k === doorK) continue; doorFit(d, e, q.c, q.y0, q.w, q.h, COL.dark, { k, pal: 0, params: { style: 'plank', arch: 1, surround: 0.2, voussoirs: 1, step: 0, handle: 0 } }); continue; }
      const small = q.cell.kind === 'small';
      windowFit(d, e, q.c, q.y0, q.w, q.h, { frame: COL.dark, surround: small ? 0.06 : 0.14, k, pal: 0, params: { style: q.cell.arch ? 'arched' : 'casement', voussoirs: q.cell.arch ? 1 : 0, lintel: 0, sill: small ? 0.04 : 0.08, rows: small ? 1 : 3, bars: small ? 1 : 0, glass: 0 } });
    }
  }
}
/*
 * The Italian town's wall props: kit parts, near level only.
 * walllamps  lanterns on curly iron brackets at first-floor height, one every `every` metres of street (a house carries one when its share of the street comes up), near a party wall; lit at dusk (glow slots)
 * pots       geraniums in terracotta pots on sills (chance per window, one or two), a pair at the door
 * plates     a small blue enamel plate by a corner (the street's name) and a house number by the door
 */
export function walllamps(d, s) {
  if (!kitOn(d) || !d.prism || d.prism.y0 > 0.6 + (d.at.fOff || 0)) return;
  const every = d.val(s.every ?? 17), y = d.prism.y0 + Math.min(d.at.floorH * d.val(s.at ?? 1.15), d.prism.y1 - d.prism.y0 - 0.6);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    if (e.L < 3) continue; if (R(d, e.i, 0xb5) > Math.min(1, e.L / every)) continue;
    const c = R(d, e.i, 0xb6) < 0.5 ? 0.45 : e.L - 0.45; lampFit(d, e, c, y, { k: e.i });
  }
}
export function pots(d, s) {
  if (!kitOn(d) || !d.prism) return; const at = d.at, fl = floorsOf(d, s, [1, -1]), chance = d.val(s.chance ?? 0.3), doorP = d.val(s.door ?? 0.5);
  for (const e of edgesOf(d, d.prism.poly, s.edges ?? 'front')) {
    for (let f = fl.f0; f <= fl.f1; f++) {
      const ops = at.old ? oldOpenings(d, e, d.prism.y0, f).filter((q) => q.cell.kind === 'window') : Array.from({ length: e.bays }, (_, k) => ({ k, c: ((k + 0.5) / e.bays) * e.L, y0: fl.y0 + f * fl.fh + 0.3 * fl.fh, w: (0.56 * e.L) / e.bays }));
      for (const q of ops) {
        const k = e.i * 4096 + f * 64 + q.k; if (R(d, k, 0xb7) > chance || q.w < 0.5) continue;
        const two = q.w > 0.8 && R(d, k, 0xb8) < 0.45; for (const dx of two ? [-0.22, 0.22] : [(R(d, k, 0xb9) - 0.5) * 0.4]) potFit(d, e, q.c + dx * q.w, q.y0 + 0.01, { k: k * 2 + (dx > 0 ? 1 : 0), lift: 0.02 });
      }
    }
  }
  const e = at.doorEdge; if (!e || d.prism.y0 > 0.6 || R(d, 7, 0xba) > doorP) return;
  const c = (((at.doorBay ?? 0) + 0.5) / e.bays) * e.L, half = at.old ? Math.min(0.85, (e.L / e.bays) * 0.32) : 0.75;
  for (const sg of [-1, 1]) { const cc = c + sg * (half + 0.22); if (cc > 0.3 && cc < e.L - 0.3) potFit(d, e, cc, d.prism.y0, { k: 9000 + sg, lift: 0.03, params: { radius: 0.19, height: 0.3 } }); }
}
export function plates(d, s) {
  if (!kitOn(d) || !d.prism || d.prism.y0 > 0.6) return; const e = mainFront(d, d.prism.poly); if (!e || e.L < 3) return;
  if (R(d, 3, 0xbb) < d.val(s.chance ?? 0.3)) { const c = R(d, 3, 0xbc) < 0.5 ? 0.6 : e.L - 0.6; signFit(d, e, c, d.prism.y0 + d.val(s.at ?? 2.9), 0.46, 0.2, COL.blue, { k: 31, frame: COL.white, params: { style: 'plate', border: 0.018 } }); }
  const dk = d.at.doorEdge && d.at.doorEdge.i === e.i ? d.at.doorBay : null; if (dk === null || dk === undefined || R(d, 4, 0xbd) > d.val(s.number ?? 0.7)) return;
  const c = ((dk + 0.5) / e.bays) * e.L + (e.L / e.bays) * 0.32; if (c < e.L - 0.2) signFit(d, e, c, d.prism.y0 + 1.75, 0.16, 0.12, COL.blue, { k: 32, frame: COL.white, params: { style: 'plate', border: 0.012 } });
}
export const OPS = { walllamps, pots, plates, drains, frames,  rollers, clerestory, glassBands, balcony, bay, shutters, windows, door, steps, porch, awnings, cornice, band, signs, acunits, stair, piers, soffit, chimney, altana, dovecote, skylights, dormers, rooftop, parapet, yard, driveway, fence, trees, wires, fountain };
void hash; void inset; void KIND;
