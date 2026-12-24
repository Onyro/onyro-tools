// Plan -> geometry. Shell, window kit, roofs, garden and interior go into merge buckets keyed by material type;
// kit members (frames, mullions, glass panes, fins, railings, light strips) are unit-cube instances.
import { Buckets, wallFace, roundedRect, inset } from './geo.js';
import { faceFrame, facePoint, toHouse } from './plan.js';
import { windowDetail, railDetail, sillDetail, slabsDetail, dripDetail, tilePlane, capLine, eaveLine, interiorDetail } from './detail.js';
import { mulberry32 } from './rng.js';
import { buildGarden2 } from './garden2.js';
import { buildEntrance, buildEntranceWalk } from './entrance.js';

const FACES = ['front', 'back', 'left', 'right'];
export function wallType(k) { return k.wallMat; }
export function slabType(k) { return k.slabMaterial && k.slabMaterial !== 'auto' ? '_slab' : k.slabMat === 'wall' ? k.wallMat : k.slabMat; }

// ---------- kit instances ----------
export class Kit {
  constructor() { this.m = new Map(); }
  get(key) { let b = this.m.get(key); if (!b) { b = { mat: [], col: [], lit: [] }; this.m.set(key, b); } return b; }
  // centre and size in volume space (axis aligned in the volume), placed with B's volume transform; extra yaw optional
  add(key, B, c, size, col = null, lit = 0, yaw = 0) {
    const p = B.P(c), cs = Math.cos(yaw), sn = Math.sin(yaw), C = B.c * cs - B.s * sn, S = B.s * cs + B.c * sn;
    const b = this.get(key);
    b.mat.push(C * size[0], 0, -S * size[0], 0, 0, size[1], 0, 0, S * size[2], 0, C * size[2], 0, p[0], p[1], p[2], 1);
    b.col.push(...(col || [1, 1, 1])); b.lit.push(lit);
  }
  // oriented member: axis vectors X, Y, Z (scaled) in volume space
  addM(key, B, c, X, Y, Z, col = null, lit = 0) {
    const p = B.P(c), x = B.Nr(X), y = B.Nr(Y), z = B.Nr(Z), b = this.get(key);
    b.mat.push(x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1); b.col.push(...(col || [1, 1, 1])); b.lit.push(lit);
  }
  merge(o) { for (const [k, b] of o.m) { const t = this.get(k); t.mat = t.mat.concat(b.mat); t.col = t.col.concat(b.col); t.lit = t.lit.concat(b.lit); } }
  count() { let n = 0; for (const b of this.m.values()) n += b.lit.length; return n; }
}
// a member box given in face coordinates (u along the face, v up, depth into the wall): converts to volume axes
export function faceBox(K, key, B, F, u0, u1, v0, v1, d0, d1, col, lit = 0) {
  const c = facePoint(F, (u0 + u1) / 2, (v0 + v1) / 2, (d0 + d1) / 2), along = Math.abs(u1 - u0), dep = Math.abs(d1 - d0);
  const alongX = Math.abs(F.U[0]) > 0.5;
  K.add(key, B, c, alongX ? [along, v1 - v0, dep] : [dep, v1 - v0, along], col, lit);
}

const hex = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(c => Math.pow(c, 2.2)); };

// ---------- shell: walls, slabs, roofs, plinths, posts (hero and mid) ----------
export function buildShell(THREE, plan, { inner = true } = {}) {
  const k = plan.k, B = new Buckets(), wt = wallType(k), st = slabType(k);
  B.kit = new Kit();
  for (const v of plan.volumes) {
    B.setVolume(v);
    const mat = v.mat === 'slab' ? st : v.mat === 'wall' ? wt : v.mat;
    if (v.kind === 'box') boxShell(THREE, B, plan, v, mat, st, inner);
    else if (v.kind === 'slab') slabShell(THREE, B, plan, v, v.mat === 'slab' ? st : mat);
    else if (v.kind === 'post') B.box('metal', -v.w / 2, 0, -v.d / 2, v.w / 2, v.h, v.d / 2);
    else if (v.kind === 'blade' || v.kind === 'plinth') { if (inner && k.heroDetail) B.bevelBox(mat, -v.w / 2, 0, -v.d / 2, v.w / 2, v.h, v.d / 2, 0.01, null, new Set(['bottom'])); else B.box(mat, -v.w / 2, 0, -v.d / 2, v.w / 2, v.h, v.d / 2); }
    else if (v.kind === 'cyl') { const lp = circle(v.w / 2, 20); B.ring(mat, lp, 0, v.h); B.poly(mat, THREE, lp, v.h, true); }
    else if (v.kind === 'ramp') ramp(B, v, mat);
    else if (v.kind === 'prism') prism(B, v);
    else if (v.kind === 'hip') hip(B, v, mat, k);
  }
  // rooflights over the skylight wells: a 25 cm upstand in the wall material, a glass light on top
  for (const sk of plan.skylights || []) { const v = plan.volumes[sk.vol]; B.setVolume(v); const y = v.h + (v.roof === 'parapet' ? 0.01 : 0), t = 0.1, mat = v.mat === 'wall' ? wt : v.mat;
    for (const [x0, z0, x1, z1] of [[sk.x0 - t, sk.z0 - t, sk.x1 + t, sk.z0], [sk.x0 - t, sk.z1, sk.x1 + t, sk.z1 + t], [sk.x0 - t, sk.z0, sk.x0, sk.z1], [sk.x1, sk.z0, sk.x1 + t, sk.z1]]) B.box(mat, x0, y, z0, x1, y + 0.25, z1, new Set(['bottom']));
    B.kit?.add('glass', B, [(sk.x0 + sk.x1) / 2, y + 0.26, (sk.z0 + sk.z1) / 2], [sk.x1 - sk.x0 + 0.16, 0.02, sk.z1 - sk.z0 + 0.16], null, 0); }
  B.setIdentity();
  for (const g of plan.garden) if (g.type === 'plinth') { B.setVolume({ x: g.x, y: 0, z: g.z, rot: g.rot }); B.box(wt === 'render' ? 'render' : 'stone', -g.w / 2, g.y0, -g.d / 2, g.w / 2, g.y1, g.d / 2, new Set(['top'])); B.setIdentity(); }
  return B;
}
const circle = (r, n) => { const o = []; for (let i = 0; i < n; i++) { const a = -i / n * Math.PI * 2 + Math.PI / 2; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; };
function holesAll(plan, v, y0, y1) {
  const out = [];
  for (const h of plan.holes) if (h.y >= v.y + y0 - 0.05 && h.y <= v.y + y1 + 0.3) {
    const r = { x0: Math.max(-v.w / 2 + 0.02, h.house.x0 - v.x), x1: Math.min(v.w / 2 - 0.02, h.house.x1 - v.x), z0: Math.max(-v.d / 2 + 0.02, h.house.z0 - v.z), z1: Math.min(v.d / 2 - 0.02, h.house.z1 - v.z) };
    if (r.x1 - r.x0 > 0.05 && r.z1 - r.z0 > 0.05) out.push(r);
  }
  return out;
}
function holesFor(plan, v, y0, y1) { return holesAll(plan, v, y0, y1)[0] || null; }
// a slab with any number of rectangular holes (a stair well and a double-height void in the same floor plate)
function slabHoles(B, key, x0, y0, z0, x1, y1, z1, hs) {
  if (hs.length <= 1) return B.boxHole(key, x0, y0, z0, x1, y1, z1, hs[0] || null);
  // ring() faces outward for a loop ordered x0z0 -> x0z1 -> x1z1 -> x1z0; a hole's ring must face into the hole (the other order)
  const T = B.T3 || globalThis.__villaTHREE, out = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], holes = hs.map(h => [[h.x0, h.z0], [h.x1, h.z0], [h.x1, h.z1], [h.x0, h.z1]]);
  B.poly(key, T, out, y1, true, holes); B.poly(key, T, out, y0, false, holes); B.ring(key, out, y0, y1);
  for (const h of holes) B.ring(key, h, y0, y1);
}
// the spandrels of a round arch inside a rectangular opening: two faces and the curved soffit, through the wall
function archInfill(THREE, B, F, at, w, ys, t) {
  const r = w / 2, u0 = at - r, u1 = at + r, yt = ys + r + 0.06, n = 18, arc = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; arc.push([at + r * Math.cos(a), ys + r * Math.sin(a)]); } // from u1 over the top to u0
  const pts = [[u0, yt], [u1, yt], ...arc], tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
  const P = (p, d) => facePoint(F, p[0], p[1], d), N = F.N || [F.U[2], 0, -F.U[0]];
  for (const [d, sg] of [[0, 1], [t, -1]]) for (const [a, b, c] of tris) B.triO('plaster', [P(pts[a], d), P(pts[b], d), P(pts[c], d)], N.map(x => x * sg));
  for (let i = 0; i < n; i++) { const p = arc[i], q = arc[i + 1], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], inw = [at - m[0], ys - m[1]];
    B.quadO('plaster', [P(p, 0), P(q, 0), P(q, t), P(p, t)], [F.U[0] * inw[0], inw[1], F.U[2] * inw[0]]); }
}
function roomAt(plan, v, p) {
  return plan.rooms.find(r => r.vol === v.id && p[0] > r.x0 - 0.4 && p[0] < r.x1 + 0.4 && p[2] > r.z0 - 0.4 && p[2] < r.z1 + 0.4 && p[1] >= r.y - 0.05 && p[1] <= r.y + r.h + 0.3);
}
export function lampOf(plan, room) {
  const L = room && plan.lamps.find(l => l.room === room.id); if (!L) return [0, 0, 0, 0];
  const p = toHouse(plan.volumes[room.vol], L.p); return [p[0], p[1], p[2], L.power];
}
function boxShell(THREE, B, plan, v, mat, st, inner) {
  const k = plan.k, top = v.h - v.roofT;
  for (const f of FACES) {
    const ty = v.faces[f], t = v.t[f], F = faceFrame(v, f);
    if (ty === 'open' || ty === 'glass' || t <= 0) {
      continue; }
    const side = f === 'left' || f === 'right', ua = side ? (f === 'right' ? v.t.front : v.t.back) : 0, ub = side ? F.len - (f === 'right' ? v.t.back : v.t.front) : F.len;
    const holes = plan.openings.filter(o => o.vol === v.id && o.face === f).map(o => ({ u0: o.u0, u1: o.u1, v0: o.v0, v1: o.v1, sill: o.sill || (o.kind !== 'door' && o.kind !== 'curtain' && o.kind !== 'passage' && !o.frame) }));
    const ub2 = [], vb2 = [];
    if (inner && v.int) {
      for (const r of plan.rooms) if (r.vol === v.id) for (const x of side ? [r.z0, r.z1] : [r.x0, r.x1]) {
        // project the room boundary on this face's u axis
        const u = f === 'front' ? x + v.w / 2 : f === 'back' ? v.w / 2 - x : f === 'right' ? v.d / 2 - x : x + v.d / 2; ub2.push(u); }
      for (let s = 1; s < v.st; s++) vb2.push(v.floorT + s * (top - v.floorT) / v.st);
    }
    // the far ends of side walls are capped when the neighbouring front/back wall is missing
    const nA = side ? (f === 'right' ? 'front' : 'back') : null, nB = side ? (f === 'right' ? 'back' : 'front') : null;
    wallFace(B, F, { ua, ub, v0: v.floorT, v1: top, t, holes, outer: mat, reveal: v.lining || undefined, inner: inner && v.int ? 'plaster' : null, ubreaks: ub2, vbreaks: vb2,
      innerLamp: (u, y) => lampOf(plan, roomAt(plan, v, facePoint(F, u, y, t + 0.2))),
      capA: side ? v.t[nA] <= 0 : true, capB: side ? v.t[nB] <= 0 : true });
  }
  // floor and roof slabs (with a hole over a stair), parapet, roofs
  const ov = 0, h0 = holesFor(plan, v, 0, v.floorT), h1 = holesFor(plan, v, top, v.h), detail = inner && k.heroDetail;
  if (!(detail && slabsDetail(B, plan, v, st, k, h0, h1, top))) {
  slabHoles(B, st, -v.w / 2 - ov, 0, -v.d / 2 - ov, v.w / 2 + ov, v.floorT, v.d / 2 + ov, holesAll(plan, v, 0, v.floorT));
  slabHoles(B, st, -v.w / 2, top, -v.d / 2, v.w / 2, v.h, v.d / 2, holesAll(plan, v, top, v.h));
  }
  if (v.roof === 'parapet' && k.parapetH > 0) {
    const p = k.parapetH, T = 0.2, w = v.w / 2, d = v.d / 2;
    B.box(mat, -w, v.h, d - T, w, v.h + p, d); B.box(mat, -w, v.h, -d, w, v.h + p, -d + T); B.box(mat, -w, v.h, -d + T, -w + T, v.h + p, d - T); B.box(mat, w - T, v.h, -d + T, w, v.h + p, d - T);
  }
  if (['gable', 'hip', 'mono', 'mansard', 'barrel'].includes(v.roof)) pitched(THREE, B, v, k, mat, detail ? mulberry32(plan.seed * 31 + v.id) : null, (plan.base ?? 0) - k.plinth - v.y);
  // trim: cornice, string courses, quoins, pilasters
  if (k.cornice) for (const [x0, z0, x1, z1] of [[-v.w / 2 - 0.15, v.d / 2, v.w / 2 + 0.15, v.d / 2 + 0.15], [-v.w / 2 - 0.15, -v.d / 2 - 0.15, v.w / 2 + 0.15, -v.d / 2], [-v.w / 2 - 0.15, -v.d / 2, -v.w / 2, v.d / 2], [v.w / 2, -v.d / 2, v.w / 2 + 0.15, v.d / 2]]) B.box('trim', x0, top - 0.25, z0, x1, top, z1);
  if (k.stringCourse) for (let s = 1; s < v.st; s++) { const y = v.floorT + s * (top - v.floorT) / v.st; for (const [x0, z0, x1, z1] of [[-v.w / 2 - 0.04, v.d / 2, v.w / 2 + 0.04, v.d / 2 + 0.04], [-v.w / 2 - 0.04, -v.d / 2 - 0.04, v.w / 2 + 0.04, -v.d / 2], [-v.w / 2 - 0.04, -v.d / 2, -v.w / 2, v.d / 2], [v.w / 2, -v.d / 2, v.w / 2 + 0.04, v.d / 2]]) B.box('trim', x0, y - 0.06, z0, x1, y + 0.08, z1); }
  if (k.quoins) for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = v.floorT, i = 0; y < top - 0.3; y += 0.32, i++) {
    const a = i % 2 ? 0.5 : 0.3, x = sx * v.w / 2, z = sz * v.d / 2;
    B.box('trim', Math.min(x, x - sx * a) - (sx > 0 ? 0 : 0.02), y, Math.min(z, z - sz * 0.3) - (sz > 0 ? 0 : 0.02), Math.max(x, x - sx * a) + (sx > 0 ? 0.02 : 0), y + 0.28, Math.max(z, z - sz * 0.3) + (sz > 0 ? 0.02 : 0));
  }
  if (k.pilasters > 0) for (let i = 0; i < k.pilasters; i++) { const x = -v.w / 2 + (i + 0.5) * v.w / k.pilasters; B.box('trim', x - 0.2, v.floorT, -v.d / 2 - 0.08, x + 0.2, top, -v.d / 2); }
}
function pitched(THREE, B, v, k, wallMat, rnd = null, gY = 0, oh = null) {
  const kind = { membrane: 0, tile: 1, slate: 2, metal: 3 }[k.roofMat] ?? 1;
  const p = k.pitch * Math.PI / 180, o = oh ?? k.roofOverhang, along = v.w >= v.d, L = (along ? v.w : v.d) / 2, S = (along ? v.d : v.w) / 2, tp = Math.tan(p), y = v.h, th = 0.14;
  // work in a frame where the ridge runs along X; swap axes for deep plans
  const P = (x, yy, z) => along ? [x, yy, z] : [z, yy, -x];
  const plane = (a, b, c, d, uvs) => { B.quad('roof', P(...a), P(...b), P(...c), P(...d), uvs); B.quad('timber', P(...d), P(...c), P(...b), P(...a), uvs); if (rnd && kind) tilePlane(B, P(...a), P(...b), P(...c), P(...d), kind, rnd); };
  const cap = (a, b) => { if (rnd && kind && kind !== 3) capLine(B, P(...a), P(...b), kind); }, eave = (a, b) => { if (rnd) eaveLine(B, P(...a), P(...b), gY, 'trim'); };
  const ye = y - o * tp, yr = y + S * tp, Lo = L + o, So = S + o;
  const gable = (x, sign) => { const pts = [[x, y, S], [x, yr, 0], [x, y, -S]]; if (sign > 0) B.tri(wallMat, P(...pts[0]), P(...pts[2]), P(...pts[1]), [[S, y], [-S, y], [0, yr]]); else B.tri(wallMat, P(...pts[0]), P(...pts[1]), P(...pts[2]), [[S, y], [0, yr], [-S, y]]); };
  const slopeLen = So / Math.cos(p);
  if (v.roof === 'gable') {
    plane([-Lo, ye, So], [Lo, ye, So], [Lo, yr + th, 0], [-Lo, yr + th, 0], [[-Lo, 0], [Lo, 0], [Lo, slopeLen], [-Lo, slopeLen]]);
    plane([Lo, ye, -So], [-Lo, ye, -So], [-Lo, yr + th, 0], [Lo, yr + th, 0], [[Lo, 0], [-Lo, 0], [-Lo, slopeLen], [Lo, slopeLen]]);
    gable(L, 1); gable(-L, -1); cap([-Lo, yr + th, 0], [Lo, yr + th, 0]); eave([-Lo, ye, So], [Lo, ye, So]); eave([Lo, ye, -So], [-Lo, ye, -So]);
  } else if (v.roof === 'mono') {
    const yb = y + 2 * S * tp;
    plane([-Lo, ye, So], [Lo, ye, So], [Lo, yb + o * tp, -So], [-Lo, yb + o * tp, -So], [[-Lo, 0], [Lo, 0], [Lo, 2 * slopeLen], [-Lo, 2 * slopeLen]]);
    for (const sx of [-1, 1]) { const a = [sx * L, y, S], b = [sx * L, y, -S], c = [sx * L, yb, -S]; if (sx > 0) B.tri(wallMat, P(...a), P(...b), P(...c), [[S, y], [-S, y], [-S, yb]]); else B.tri(wallMat, P(...a), P(...c), P(...b), [[S, y], [-S, yb], [-S, y]]); }
    B.quad(wallMat, P(L, y, -S), P(-L, y, -S), P(-L, yb, -S), P(L, yb, -S), [[L, y], [-L, y], [-L, yb], [L, yb]]); eave([-Lo, ye, So], [Lo, ye, So]);
  } else if (v.roof === 'hip' || v.roof === 'mansard') {
    const hip = (Lx, Sz, y0, ang, rr) => { const t2 = Math.tan(ang), yt = y0 + Sz * t2, r = Math.max(0, Lx - Sz), ridge = rr ?? r;
      plane([-Lx, y0, Sz], [Lx, y0, Sz], [ridge, yt, 0], [-ridge, yt, 0], [[-Lx, 0], [Lx, 0], [ridge, Sz], [-ridge, Sz]]);
      plane([Lx, y0, -Sz], [-Lx, y0, -Sz], [-ridge, yt, 0], [ridge, yt, 0], [[Lx, 0], [-Lx, 0], [-ridge, Sz], [ridge, Sz]]);
      for (const sx of [-1, 1]) { const a = [sx * Lx, y0, sx * Sz], b = [sx * Lx, y0, -sx * Sz], c = [sx * ridge, yt, 0];
        B.tri('roof', P(...a), P(...b), P(...c), [[Sz, 0], [-Sz, 0], [0, Sz]]); B.tri('timber', P(...c), P(...b), P(...a), [[0, Sz], [-Sz, 0], [Sz, 0]]);
        if (rnd && kind) tilePlane(B, P(...a), P(...b), P(...c), P(...c), kind, rnd); }
      cap([-ridge, yt, 0], [ridge, yt, 0]); for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) cap([sx * Lx, y0, sz * Sz], [sx * ridge, yt, 0]);
      return yt; };
    const eaves4 = (yy) => { eave([-Lo, yy, So], [Lo, yy, So]); eave([Lo, yy, -So], [-Lo, yy, -So]); eave([Lo, yy, So], [Lo, yy, -So]); eave([-Lo, yy, -So], [-Lo, yy, So]); };
    if (v.roof === 'hip') { hip(Lo, So, ye, p); eaves4(ye); }
    else { // mansard: steep lower slope to an inset, then a shallow hip
      const mh = Math.min(2.6, k.storeyH * 0.8), steep = 72 * Math.PI / 180, ins = mh / Math.tan(steep), Li = L - ins, Si = S - ins;
      for (const [a, b, c, d] of [[[-Lo, ye, So], [Lo, ye, So], [Li, y + mh, Si], [-Li, y + mh, Si]], [[Lo, ye, -So], [-Lo, ye, -So], [-Li, y + mh, -Si], [Li, y + mh, -Si]], [[Lo, ye, So], [Lo, ye, -So], [Li, y + mh, -Si], [Li, y + mh, Si]], [[-Lo, ye, -So], [-Lo, ye, So], [-Li, y + mh, Si], [-Li, y + mh, -Si]]])
      { B.quad('roof', P(...a), P(...b), P(...c), P(...d), [[a[0] + a[2], 0], [b[0] + b[2], 0], [c[0] + c[2], 2.8], [d[0] + d[2], 2.8]]); if (rnd && kind) tilePlane(B, P(...a), P(...b), P(...c), P(...d), kind, rnd); }
      hip(Li, Si, y + mh, p * 0.5); eaves4(ye);
    }
  } else if (v.roof === 'barrel') {
    const n = 14, rise = Math.min(S, S * tp), arc = [];
    for (let i = 0; i <= n; i++) { const a = i / n; arc.push([So - 2 * So * a, y + rise * Math.sin(Math.PI * a) - (a === 0 || a === 1 ? o * 0.3 : 0)]); }
    eave([-Lo, arc[0][1], arc[0][0]], [Lo, arc[0][1], arc[0][0]]); eave([Lo, arc[n][1], arc[n][0]], [-Lo, arc[n][1], arc[n][0]]);
    for (let i = 0; i < n; i++) { const [z0, y0] = arc[i], [z1, y1] = arc[i + 1]; plane([-Lo, y0, z0], [Lo, y0, z0], [Lo, y1, z1], [-Lo, y1, z1], [[-Lo, i * 1], [Lo, i], [Lo, i + 1], [-Lo, i + 1]]); }
    for (const sx of [-1, 1]) for (let i = 0; i < n; i++) { const [z0, y0] = arc[i], [z1, y1] = arc[i + 1]; const a = [sx * L, y, Math.min(S, Math.max(-S, z0))], b = [sx * L, y0, z0], c = [sx * L, y1, z1]; if (sx > 0) B.tri(wallMat, P(...a), P(...c), P(...b), [[a[2], y], [z1, y1], [z0, y0]]); else B.tri(wallMat, P(...a), P(...b), P(...c), [[a[2], y], [z0, y0], [z1, y1]]); }
  }
  for (let i = 0; i < k.chimneys; i++) { const x = (i % 2 ? -1 : 1) * L * 0.45, z = -S * 0.3; const c = P(x, 0, z); B.box(wallMat, c[0] - 0.35, y - 0.5, c[2] - 0.35, c[0] + 0.35, yr + 0.9, c[2] + 0.35); }
}
function slabShell(THREE, B, plan, v, mat) {
  const h0 = holesFor(plan, v, 0, v.h);
  if (v.r <= 0.02 && !v.notch && !v.taper) { if (plan.k.heroDetail && B.kit && !h0) { B.bevelBox(mat, -v.w / 2, 0, -v.d / 2, v.w / 2, v.h, v.d / 2, 0.012); dripDetail(B, v); return; } return slabHoles(B, mat, -v.w / 2, 0, -v.d / 2, v.w / 2, v.h, v.d / 2, holesAll(plan, v, 0, v.h)); }
  const top = roundedRect(v.w, v.d, v.r, 6, v.notch, v.nw, v.nx);
  if (v.taper > 0) { // thin edge band, then a taper in to the full thickness
    const edge = Math.min(v.h * 0.45, 0.35), bot = inset(top, v.taper);
    B.poly(mat, THREE, top, v.h, true); B.ring(mat, top, v.h - edge, v.h); B.loft(mat, top, bot, v.h - edge, 0); B.poly(mat, THREE, bot, 0, false);
  } else { B.poly(mat, THREE, top, v.h, true); B.poly(mat, THREE, top, 0, false); B.ring(mat, top, 0, v.h); }
}
function ramp(B, v, mat) { // a wedge: full height at -x end, zero at +x end
  const w = v.w / 2, d = v.d / 2, h = v.h;
  B.quad(mat, [-w, 0, d], [w, 0, d], [w, 0.01, d], [-w, h, d], [[-w, 0], [w, 0], [w, 0.01], [-w, h]]);
  B.quad(mat, [w, 0, -d], [-w, 0, -d], [-w, h, -d], [w, 0.01, -d], [[w, 0], [-w, 0], [-w, h], [w, 0.01]]);
  B.quad(mat, [-w, h, d], [w, 0.01, d], [w, 0.01, -d], [-w, h, -d], [[-w, d], [w, d], [w, -d], [-w, -d]]);
  B.quad(mat, [-w, 0, -d], [-w, 0, d], [-w, h, d], [-w, h, -d], [[-d, 0], [d, 0], [d, h], [-d, h]]);
}
// a faceted roof over a w x d footprint: a ridge from rx0 to rx1 at z = rz, h above the eave; two trapezoids, two hips,
// a flat soffit and (lean > 0) a fascia band that leans out from the eave line; edges get trim members in the kit
function hip(B, v, mat, k) {
  const w = v.w / 2, d = v.d / 2, h = v.h, L = v.lean || 0, r0 = [Math.max(-w + 0.01, v.rx0), h, v.rz], r1 = [Math.min(w - 0.01, v.rx1), h, v.rz];
  const e = [[-w, 0, d], [w, 0, d], [w, 0, -d], [-w, 0, -d]], c = [0, h * 0.4, v.rz];
  const out = pts => { const m = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length, a[2] + p[2] / pts.length], [0, 0, 0]); return [m[0] - c[0], m[1] - c[1], m[2] - c[2]]; };
  for (const q of [[e[0], e[1], r1, r0], [e[2], e[3], r0, r1]]) B.quadO(mat, q, out(q));
  for (const t of [[e[1], e[2], r1], [e[3], e[0], r0]]) B.triO(mat, t, out(t));
  B.quadO(mat, [e[0], e[3], e[2], e[1]], [0, -1, 0]);
  if (L > 0) { const f = [[-w - L, -0.9, d + L], [w + L, -0.9, d + L], [w + L, -0.9, -d - L], [-w - L, -0.9, -d - L]];
    for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4], q = [f[i], f[(i + 1) % 4], b, a]; B.quadO(mat, q, out([a, b, f[i], f[(i + 1) % 4]]).map((x, j) => j === 1 ? 0 : x)); } }
  const K = B.kit; if (!K) return; const tc = hex(k.trimColour || '#f2f2f0'), seg = (a, b, s = 0.06) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], X = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...X) || 1, u = X.map(x => x / l), up = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], Z = [u[1] * up[2] - u[2] * up[1], u[2] * up[0] - u[0] * up[2], u[0] * up[1] - u[1] * up[0]], zl = Math.hypot(...Z), Zn = Z.map(x => x / zl * s), Y = [Zn[1] * u[2] - Zn[2] * u[1], Zn[2] * u[0] - Zn[0] * u[2], Zn[0] * u[1] - Zn[1] * u[0]].map(x => x / s * s); K.addM('metal', B, m, X, Y, Zn, tc); };
  for (let i = 0; i < 4; i++) seg(e[i], e[(i + 1) % 4]);
  seg(r0, r1); seg(e[0], r0); seg(e[3], r0); seg(e[1], r1); seg(e[2], r1);
}
function prism(B, v) { // a glass blade whose top is cut on a slant; edges in dark metal (kit added separately)
  const w = v.w / 2, d = v.d / 2, h = v.h, c = v.cut, yl = h - c;
  const P = [[-w, 0, d], [w, 0, d], [w, 0, -d], [-w, 0, -d], [-w, h, d], [w, yl, d], [w, yl, -d], [-w, h, -d]];
  const q = (a, b, c2, dd) => B.quad('glassSolid', P[a], P[b], P[c2], P[dd], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  q(0, 1, 5, 4); q(2, 3, 7, 6); q(1, 2, 6, 5); q(3, 0, 4, 7); q(4, 5, 6, 7);
}

// ---------- window kit ----------
export function buildKit(THREE, plan, B, { level = 'hero' } = {}) {
  const k = plan.k, K = new Kit(), fc = hex(k.frameColour), sc = hex(k.shutterColour), fw = k.frameW, hero = level === 'hero';
  for (const o of plan.openings) {
    const v = plan.volumes[o.vol]; B.setVolume(v); const F = faceFrame(v, o.face), lit = o.lit || 0, w = o.u1 - o.u0, h = o.v1 - o.v0, D = o.depth;
    if (o.kind === 'passage' || o.entry) continue; // the main door is built by buildEntrance
    if (o.rounded) { roundedGlass(K, B, v, plan, hero, fc); continue; }
    const DET = hero && k.heroDetail; if (DET) windowDetail(K, B, F, o, k, fc, faceBox);
    // glass
    const n = Math.max(1, o.panels), pw = w / n;
    if (o.kind === 'door') { if (DET) continue; faceBox(K, 'metal', B, F, o.u0 + 0.04, o.u1 - 0.04, o.v0, o.v1 - 0.04, D, D + 0.05, hex('#2b2622')); if (hero) faceBox(K, 'metal', B, F, o.u0, o.u1, o.v1 - 0.05, o.v1, D - 0.02, D + 0.07, fc); continue; }
    if (!DET) for (let i = 0; i < n; i++) {
      const off = o.kind === 'sliding' ? (i % 2 ? 0.03 : -0.03) : 0;
      faceBox(K, 'glass', B, F, o.u0 + i * pw + 0.005, o.u0 + (i + 1) * pw - 0.005, o.v0 + 0.005, o.v1 - 0.005, D + off - 0.01, D + off + 0.01, null, lit);
    }
    if (!hero) { if (o.fins) fins(K, B, F, o, k); if (o.rail) rail(K, B, F, o, fc, hero); continue; }
    if (!DET) {
    const f = o.kind === 'frameless' || o.kind === 'curtain' ? Math.min(fw, 0.035) : fw, fd = Math.min(0.09, Math.max(0.05, o.t * 0.3 || 0.06));
    faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0, o.v0 + f, D - fd / 2, D + fd / 2, fc);
    faceBox(K, 'metal', B, F, o.u0, o.u1, o.v1 - f, o.v1, D - fd / 2, D + fd / 2, fc);
    faceBox(K, 'metal', B, F, o.u0, o.u0 + f, o.v0, o.v1, D - fd / 2, D + fd / 2, fc);
    faceBox(K, 'metal', B, F, o.u1 - f, o.u1, o.v0, o.v1, D - fd / 2, D + fd / 2, fc);
    for (let i = 1; i < n; i++) { const u = o.u0 + i * pw; faceBox(K, 'metal', B, F, u - f * 0.6, u + f * 0.6, o.v0, o.v1, D - fd / 2, D + fd / 2, fc); }
    if (o.kind === 'curtain' && o.st >= 0 && h > 2.2) faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0 + h * 0.97 - 0.02, o.v0 + h * 0.97, D - 0.03, D + 0.03, fc);
    if (o.kind === 'casement' || o.kind === 'french') faceBox(K, 'metal', B, F, (o.u0 + o.u1) / 2 - f * 0.7, (o.u0 + o.u1) / 2 + f * 0.7, o.v0, o.v1, D - fd / 2, D + fd / 2, fc);
    if (o.kind === 'sash') { const m = o.v0 + h / 2; faceBox(K, 'metal', B, F, o.u0, o.u1, m - f * 0.6, m + f * 0.6, D - 0.06, D + 0.06, fc);
      for (const a of [1 / 3, 2 / 3]) faceBox(K, 'metal', B, F, o.u0 + w * a - 0.012, o.u0 + w * a + 0.012, o.v0, o.v1, D - 0.02, D + 0.02, fc); }
    }
    if (o.sill && k.sills) { if (DET) sillDetail(B, F, o); else B.box('trim', ...sillBox(F, o)); }
    if (o.lintel) { if (DET) B.bevelBox('trim', ...lintelBox(F, o), 0.006); else B.box('trim', ...lintelBox(F, o)); }
    if (o.shutters) for (const s of [-1, 1]) { const u0 = s < 0 ? o.u0 - w / 2 - 0.02 : o.u1 + 0.02, u1 = s < 0 ? o.u0 - 0.02 : o.u1 + w / 2 + 0.02;
      faceBox(K, 'metal', B, F, u0, u1, o.v0, o.v1, -0.06, -0.02, sc);
      for (let y = o.v0 + 0.1; y < o.v1 - 0.05; y += 0.12) faceBox(K, 'metal', B, F, u0 + 0.04, u1 - 0.04, y, y + 0.03, -0.075, -0.06, sc); }
    if (o.kind === 'arched' || o.kind === 'porthole') spandrel(THREE, B, F, o, k);
    if (o.fins) fins(K, B, F, o, k);
    if (o.rail) { if (DET) railDetail(K, B, F, o, fc, faceBox); else rail(K, B, F, o, fc, hero); }
    if (o.soffit) faceBox(K, 'light', B, F, o.u0 + 0.15, o.u1 - 0.15, o.v1 - 0.03, o.v1, 0.08, 0.2, [1, 1, 1], 1);
  }
  B.setIdentity();
  for (const v of plan.volumes) if (v.kind === 'slab' && v.soffit) { B.setVolume(v); for (const s of [-1, 1]) K.add('light', B, [0, -0.02, s * (v.d / 2 - 0.4)], [v.w - 1, 0.03, 0.12], [1, 1, 1], 1); }
  for (const v of plan.volumes) if (v.kind === 'prism') { B.setVolume(v); const w = v.w / 2, d = v.d / 2; for (const [x, z] of [[-w, d], [w, d], [w, -d], [-w, -d]]) K.add('metal', B, [x, (v.h - (x > 0 ? v.cut : 0)) / 2, z], [0.12, v.h - (x > 0 ? v.cut : 0), 0.12], fc); }
  B.setIdentity();
  return K;
}
function sillBox(F, o) { const a = facePoint(F, o.u0 - 0.05, o.v0 - 0.05, -0.05), b = facePoint(F, o.u1 + 0.05, o.v0, o.t * 0.5 || 0.1); return [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])]; }
function lintelBox(F, o) { const a = facePoint(F, o.u0 - 0.15, o.v1, -0.015), b = facePoint(F, o.u1 + 0.15, o.v1 + 0.22, 0.02); return [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])]; }
function fins(K, B, F, o, k) {
  const u0 = o.u0 + (o.u1 - o.u0) * o.fins.from, n = o.fins.n, step = (o.u1 - u0) / n;
  const metal = o.fins.mat === 'metal'; for (let i = 0; i < n; i++) { const u = u0 + (i + 0.5) * step; if (metal) faceBox(K, 'metal', B, F, u - 0.06, u + 0.06, o.v0, o.v1, 0.02, 0.42, hex(k.frameColour || '#222')); else faceBox(K, 'fin', B, F, u - 0.07, u + 0.07, o.v0, o.v1, 0.02, 0.42); }
}
function rail(K, B, F, o, fc, hero) {
  if (o.rail === 'glass') { faceBox(K, 'glass', B, F, o.u0 + 0.02, o.u1 - 0.02, o.v0, o.v0 + 1.05, 0.06, 0.08, null, 0); if (hero) faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0, o.v0 + 0.06, 0.04, 0.1, fc); }
  else { faceBox(K, 'metal', B, F, o.u0, o.u1, o.v0 + 1.0, o.v0 + 1.04, 0.03, 0.09, fc); if (hero) for (let u = o.u0 + 0.06; u < o.u1; u += 0.12) faceBox(K, 'metal', B, F, u - 0.008, u + 0.008, o.v0, o.v0 + 1.0, 0.05, 0.07, fc); }
}
function spandrel(THREE, B, F, o, k) { // wall infill that turns the rectangular hole into an arch or a round porthole
  const w = o.u1 - o.u0, cu = (o.u0 + o.u1) / 2, t = o.t, mat = wallType(k), pts = [], holes = [];
  if (o.kind === 'arched') { const vs = o.v1 - w / 2; pts.push([o.u0, vs], [o.u0, o.v1], [o.u1, o.v1], [o.u1, vs]); for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; pts.push([cu + Math.cos(a) * w / 2, vs + Math.sin(a) * w / 2]); } }
  else { pts.push([o.u0, o.v0], [o.u1, o.v0], [o.u1, o.v1], [o.u0, o.v1]); const r = Math.min(w, o.v1 - o.v0) / 2 - 0.02, cv = (o.v0 + o.v1) / 2, c = []; for (let i = 0; i < 20; i++) { const a = -i / 20 * Math.PI * 2; c.push([cu + Math.cos(a) * r, cv + Math.sin(a) * r]); } holes.push(c); }
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(...p)), holes.map(h => h.map(p => new THREE.Vector2(...p)))), all = pts.concat(...holes);
  for (const [a, b, c] of tris) { const A = all[a], Bq = all[b], C = all[c];
    const cr = (Bq[0] - A[0]) * (C[1] - A[1]) - (Bq[1] - A[1]) * (C[0] - A[0]), [p, q, r] = cr > 0 ? [A, Bq, C] : [A, C, Bq];
    B.tri(mat, facePoint(F, p[0], p[1], 0), facePoint(F, q[0], q[1], 0), facePoint(F, r[0], r[1], 0), [p, q, r]);
    B.tri('plaster', facePoint(F, p[0], p[1], t), facePoint(F, r[0], r[1], t), facePoint(F, q[0], q[1], t), [p, r, q]); }
  const curve = o.kind === 'arched' ? pts.slice(3).concat([[o.u0, o.v1 - w / 2]]) : holes[0].concat([holes[0][0]]);
  for (let i = 0; i + 1 < curve.length; i++) { const a = curve[i], b = curve[i + 1];
    B.quad(mat, facePoint(F, b[0], b[1], 0), facePoint(F, a[0], a[1], 0), facePoint(F, a[0], a[1], t), facePoint(F, b[0], b[1], t), [[i + 1, 0], [i, 0], [i, t], [i + 1, t]]); }
}
function roundedGlass(K, B, v, plan, hero, fc) {
  if (v._rg) return; v._rg = true; // one pass per glass volume (its four openings share it)
  const loop = roundedRect(v.w, v.d, v.r, 4), lit = plan.openings.filter(o => o.vol === v.id).reduce((m, o) => Math.max(m, o.lit || 0), 0);
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
    const yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.round(L / 2.4));
    for (let j = 0; j < n; j++) { const t0 = (j + 0.5) / n, cx = a[0] + (b[0] - a[0]) * t0, cz = a[1] + (b[1] - a[1]) * t0;
      K.add('glass', B, [cx, v.h / 2, cz], [L / n - 0.01, v.h, 0.02], null, lit, yaw);
      if (hero) K.add('metal', B, [a[0] + (b[0] - a[0]) * (j / n), v.h / 2, a[1] + (b[1] - a[1]) * (j / n)], [0.04, v.h, 0.06], fc, 0, yaw); }
  }
}

// ---------- garden ----------
// frameless glass balustrade that follows a rounded-rect slab edge: straight runs in panes <= 1.5 m with 12 mm joints,
// each corner one bent pane (faceted finely), all standing in a metal base shoe. g.skip lists run indices to leave open.
function railLoop(B, K, g, fc, hero) {
  const a = g.w / 2 - g.inset, b = g.d / 2 - g.inset, r = Math.max(0, Math.min(g.rad - g.inset, a, b)), H = g.h, t = 0.021, shoe = 0.1;
  // the path as runs: 4 straights then corners, in order around (front edge first, +z)
  const runs = [], arc = (cx, cz, a0) => { const n = Math.max(6, Math.round(r * 9)), pts = []; for (let i = 0; i <= n; i++) { const q = a0 + i / n * Math.PI / 2; pts.push([cx + r * Math.cos(q), cz + r * Math.sin(q)]); } return { pts, bent: true }; };
  runs.push({ pts: [[a - r, b], [-a + r, b]] }, arc(-a + r, b - r, Math.PI / 2), { pts: [[-a, b - r], [-a, -b + r]] }, arc(-a + r, -b + r, Math.PI),
            { pts: [[-a + r, -b], [a - r, -b]] }, arc(a - r, -b + r, -Math.PI / 2), { pts: [[a, -b + r], [a, b - r]] }, arc(a - r, b - r, 0));
  B.setVolume({ x: g.x, y: g.y, z: g.z, rot: 0 });
  const seg = (p, q, key, h, y0, th, col, gap = 0) => { const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz); if (L - 2 * gap < 0.01) return; K.add(key, B, [(p[0] + q[0]) / 2, y0 + h / 2, (p[1] + q[1]) / 2], [L - 2 * gap + (gap ? 0 : 0.004), h, th], col, 0, Math.atan2(-dz, dx)); };
  runs.forEach((run, i) => {
    if (g.skip.includes(i)) return;
    const P = run.pts;
    const EDGE = [0.5, 0.66, 0.6]; // the polished top edge of low-iron glass reads pale green
    if (run.bent) { for (let j = 0; j + 1 < P.length; j++) { seg(P[j], P[j + 1], 'glass', H - 0.05, 0.05, t, null); if (hero) { seg(P[j], P[j + 1], 'metal', shoe, -0.02, 0.07, fc); seg(P[j], P[j + 1], 'metal', 0.008, H - 0.004, t + 0.001, EDGE); } } return; }
    const [p, q] = P, L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 1.5));
    for (let j = 0; j < n; j++) { const u0 = j / n, u1 = (j + 1) / n, A = [p[0] + (q[0] - p[0]) * u0, p[1] + (q[1] - p[1]) * u0], C = [p[0] + (q[0] - p[0]) * u1, p[1] + (q[1] - p[1]) * u1];
      seg(A, C, 'glass', H - 0.05, 0.05, t, null, 0.006); if (hero) seg(A, C, 'metal', 0.008, H - 0.004, t + 0.001, EDGE, 0.006); }
    if (hero) seg(p, q, 'metal', shoe, -0.02, 0.07, fc);
  });
  B.setIdentity();
}

export function buildGarden(THREE, plan, B, K, { level = 'hero' } = {}) {
  const k = plan.k, wt = wallType(k), hero = level === 'hero', fc = hex(k.frameColour);
  B.setIdentity();
  const pools = plan.garden.filter(g => g.type === 'pool');
  if (hero) buildGarden2(THREE, plan, B, K, hero);
  buildEntrance(B, plan, hero); buildEntranceWalk(B, plan, hero); B.setIdentity();
  for (const g of plan.garden) {
    if (g.type === 'terrace') { // the terrace deck stands on its own base; the pool, if inside, is a hole in it
      const p = pools.find(q => q.y > 0.05 && q.x - q.w / 2 >= g.x0 - 1 && q.x + q.w / 2 <= g.x1 + 1 && q.z - q.d / 2 < g.z1 && q.z + q.d / 2 > g.z0);
      const hole = p ? { x0: p.x - p.w / 2 - 0.35, x1: p.x + p.w / 2 + 0.35, z0: p.z - p.d / 2 - 0.35, z1: p.z + p.d / 2 + 0.35 } : null;
      B.boxHole(g.baseKey ?? 'paving', g.x0, Math.min(0, g.y - 0.3) - 0.3, g.z0, g.x1, g.y, g.z1, hole);
      if (g.border > 0.05) { /* the border band inside the edge: a slightly raised ring in the trim stone, round the pool's hole too when the terrace has one */
        const b = g.border, t = g.y + 0.012, bx0 = g.x0, bx1 = g.x1, bz0 = g.z0 + 0.03, bz1 = g.z1;
        for (const [a, c, d, e] of [[bx0, bz1 - b, bx1, bz1], [bx0, bz0, bx0 + b, bz1 - b], [bx1 - b, bz0, bx1, bz1 - b]]) B.box('trim', a, g.y, c, d, t, e, new Set(['bottom'])); }
    } else if (g.type === 'vbed') { /* a kerbed planting bed on the terrace: four stone walls and the soil */
      const kh = g.h, t = 0.1;
      for (const [a, c, d, e] of [[g.x0, g.z0, g.x1, g.z0 + t], [g.x0, g.z1 - t, g.x1, g.z1], [g.x0, g.z0 + t, g.x0 + t, g.z1 - t], [g.x1 - t, g.z0 + t, g.x1, g.z1 - t]]) B.box('stone', a, g.y, c, d, g.y + kh, e);
      B.quad('dark', [g.x0 + t, g.y + kh - 0.06, g.z1 - t], [g.x1 - t, g.y + kh - 0.06, g.z1 - t], [g.x1 - t, g.y + kh - 0.06, g.z0 + t], [g.x0 + t, g.y + kh - 0.06, g.z0 + t], [[g.x0, -g.z1], [g.x1, -g.z1], [g.x1, -g.z0], [g.x0, -g.z0]]);
    } else if (g.type === 'pool') pool(THREE, B, g, k, hero);
    else if (g.type === 'steps') steps(B, K, g, hero);
    else if (g.type === 'court') { const x0 = g.x - g.w / 2, x1 = g.x + g.w / 2, z0 = g.z - g.d / 2, z1 = g.z + g.d / 2, y = -g.depth;
      B.box('paving', x0, y - 0.2, z0, x1, y, z1, new Set(['bottom']));
      B.ring(wt, [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], y, 0.05, true);
      for (const [a, b, c, d] of [[x0 - 0.3, z1, x1 + 0.3, z1 + 0.3], [x0 - 0.3, z0 - 0.3, x1 + 0.3, z0], [x0 - 0.3, z0, x0, z1], [x1, z0, x1 + 0.3, z1]]) B.box(wt, a, -0.1, b, c, 0.06, d, new Set(['bottom']));
      if (hero) for (let i = 0; i < Math.round(g.depth / 0.18); i++) B.box('paving', x1 - 1.4, y + i * 0.18, z0 + i * 0.28, x1 - 0.1, y + (i + 1) * 0.18, z0 + (i + 1) * 0.28 + 0.01); }
    else if (g.type === 'roller') { B.setVolume(g); const lw = g.w / g.n, gap = Math.min(0.6, lw * 0.12), m = g.mat || 'g:zinc-standing-seam'; // roller doors: ribbed leaves between steel posts, a head box over each
      for (let i = 0; i < g.n; i++) { const x0 = -g.w / 2 + i * lw + gap / 2, x1 = x0 + lw - gap; B.box(m, x0, 0, -0.05, x1, g.h, 0); if (hero) for (let y = 0.3; y < g.h - 0.1; y += 0.3) B.box('dark', x0, y - 0.008, 0, x1, y + 0.008, 0.01); B.box('g:steel-blackened', x0 - 0.06, g.h, -0.08, x1 + 0.06, g.h + 0.3, 0.06); }
      for (let i = 0; i <= g.n; i++) { const xc = -g.w / 2 + i * lw; B.box('g:steel-blackened', xc - gap / 2, 0, -0.1, xc + gap / 2, g.h + 0.45, 0.14); } B.setIdentity(); }
    else if (g.type === 'portholes') { B.setVolume(g); const rows = g.rows, r = g.r || Math.min(g.w / g.n, g.h / rows) * 0.3; // round openings: a dark recess, a thin lip
      for (let i = 0; i < g.n; i++) for (let j = 0; j < rows; j++) { const x = -g.w / 2 + (i + 0.5) * g.w / g.n, y = (j + 0.5) * g.h / rows; B.tube('dark', [[x, y, -0.3], [x, y, 0.015]], r, 20); } B.setIdentity(); }
    else if (g.type === 'arcwall') { B.setVolume(g); const N = 32, m = g.mat || wt, zf = g.t / 2, zb = -g.t / 2, top = u => g.h + g.sag * (g.flip ? (1 - u) * (1 - u) : u * u); // a wall whose top edge curves up toward +x (rot 180 for the mirror)
      for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, xa = -g.w / 2 + a * g.w, xb = -g.w / 2 + b * g.w, ta = top(a), tb = top(b), du = g.w / N;
        B.quad(m, [xa, 0, zf], [xb, 0, zf], [xb, tb, zf], [xa, ta, zf], [[xa, 0], [xb, 0], [xb, tb], [xa, ta]]); B.quad(m, [xb, 0, zb], [xa, 0, zb], [xa, ta, zb], [xb, tb, zb], [[xb, 0], [xa, 0], [xa, ta], [xb, tb]]);
        B.quad(m, [xa, ta, zf], [xb, tb, zf], [xb, tb, zb], [xa, ta, zb], [[0, 0], [du, 0], [du, g.t], [0, g.t]]); }
      B.quad(m, [-g.w / 2, 0, zb], [-g.w / 2, 0, zf], [-g.w / 2, top(0), zf], [-g.w / 2, top(0), zb], [[0, 0], [g.t, 0], [g.t, 1], [0, 1]]); B.quad(m, [g.w / 2, 0, zf], [g.w / 2, 0, zb], [g.w / 2, top(1), zb], [g.w / 2, top(1), zf], [[0, 0], [g.t, 0], [g.t, 1], [0, 1]]); B.setIdentity(); }
    else if (g.type === 'arcade') { B.setVolume(g); const m = g.mat || 'g:oak-white-rift', bw = g.w / g.n, ct = Math.min(0.3, bw * 0.1), d = g.depth, r = (bw - ct) / 2, ys = g.h * g.spring; // an arched colonnade: slim columns, round arches cut from a deep spandrel
      for (let i = 0; i <= g.n; i++) { const xc = -g.w / 2 + i * bw; B.box(m, xc - ct / 2, 0, -d / 2, xc + ct / 2, g.h, d / 2); }
      for (let i = 0; i < g.n; i++) { const c = -g.w / 2 + (i + 0.5) * bw, K = 14; for (let j = 0; j < K; j++) { const x0 = c - r + j * 2 * r / K, x1 = x0 + 2 * r / K, dx = (x0 + x1) / 2 - c, yb = Math.min(g.h - 0.05, ys + Math.sqrt(Math.max(0, r * r - dx * dx)) * 1.3); B.box(m, x0, yb, -d / 2 + 0.02, x1, g.h, d / 2 - 0.02); } }
      B.box(m, -g.w / 2 - ct, g.h - 0.01, -d / 2 - 0.05, g.w / 2 + ct, g.h + 0.35, d / 2 + 0.05); B.setIdentity(); }
    else if (g.type === 'pleats') { B.setVolume(g); const m = g.mat || wt, a = g.depth / 2, pts = []; for (let i = 0; i <= 2 * g.n; i++) pts.push([-g.w / 2 + g.w * i / (2 * g.n), i % 2 ? a : -a]); // folded panels: a regular zigzag, both faces
      for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), A = [p[0], 0, p[1]], Bq = [q[0], 0, q[1]], C = [q[0], g.h, q[1]], D = [p[0], g.h, p[1]];
        B.quad(m, A, Bq, C, D, [[0, 0], [L, 0], [L, g.h], [0, g.h]]); B.quad(m, Bq, A, D, C, [[L, 0], [0, 0], [0, g.h], [L, g.h]]); } B.setIdentity(); }
    else if (g.type === 'fins' && g.dir === 'h') { B.setVolume({ x: g.x, y: g.y, z: g.z, rot: g.rot }); for (let i = 0; i < g.n; i++) K.add(g.mat || 'fin', B, [0, (i + 0.5) * g.h / g.n, 0], [g.w, g.thick ?? 0.05, g.depth ?? 0.3]); B.setIdentity(); } // horizontal louvres: n blades over the height
    else if (g.type === 'fins') { B.setVolume({ x: g.x, y: g.y, z: g.z, rot: g.rot }); for (let i = 0; i < g.n; i++) K.add(g.mat || 'fin', B, [-g.w / 2 + (i + 0.5) * g.w / g.n, g.h / 2, 0], [g.thick ?? 0.14, g.h, g.depth ?? 0.4]); if (g.cap !== false) B.box(wt, -g.w / 2 - 0.2, g.h, -0.25, g.w / 2 + 0.2, g.h + 0.25, 0.25); B.setIdentity(); }
    else if (g.type === 'rail' && g.loop) railLoop(B, K, g, fc, hero);
    else if (g.type === 'rail') { B.setVolume({ x: g.x, y: g.y, z: g.z, rot: g.rot }); K.add('glass', B, [0, g.h / 2, 0], [g.w, g.h, 0.02], null, 0); if (hero) K.add('metal', B, [0, 0.03, 0], [g.w, 0.06, 0.06], fc); B.setIdentity(); }
    else if (g.type === 'wall') { B.setVolume({ x: g.x, y: g.y, z: g.z, rot: g.rot }); B.box(g.mat === 'wall' ? wt : g.mat, -g.w / 2, 0, -g.d / 2, g.w / 2, g.h, g.d / 2); B.setIdentity(); }
    else if (g.type === 'bwall' || g.type === 'fence') {
      const [ax, az] = g.a, [bx, bz] = g.b, L = Math.hypot(bx - ax, bz - az), yaw = -Math.atan2(bz - az, bx - ax);
      B.setVolume({ x: (ax + bx) / 2, y: 0, z: (az + bz) / 2, rot: yaw });
      if (g.type === 'bwall') B.box(wt, -L / 2, -0.2, -0.12, L / 2, g.h, 0.12, new Set(['bottom']));
      else { for (let u = -L / 2; u <= L / 2; u += 2.4) K.add('metal', B, [u, g.h / 2, 0], [0.06, g.h, 0.06], fc); for (const y of [0.15, g.h - 0.05]) K.add('metal', B, [0, y, 0], [L, 0.04, 0.03], fc); }
      B.setIdentity();
    } else if (g.type === 'gate') { B.setIdentity(); for (let u = -g.w / 2; u <= g.w / 2; u += 0.14) K.add('metal', B, [g.x + u, g.h / 2, g.z], [0.03, g.h, 0.05], fc); K.add('metal', B, [g.x, g.h - 0.03, g.z], [g.w, 0.06, 0.06], fc); }
    else if (g.type === 'path' && g.entrance) continue; // built as plates by buildEntranceWalk
    else if (g.type === 'path') B.box('paving', g.x0, -0.1, g.z0, g.x1, g.y, g.z1, new Set(['bottom']));
    else if (g.type === 'pergola' && hero) { for (const x of [g.x0, g.x1]) for (const z of [g.z0 + 0.3, g.z1]) B.box('timber', x - 0.08, g.y, z - 0.08, x + 0.08, g.y + g.h, z + 0.08);
      for (let x = g.x0; x <= g.x1; x += 0.45) B.box('timber', x - 0.03, g.y + g.h, g.z0, x + 0.03, g.y + g.h + 0.18, g.z1 + 0.2); }
  }
  return B;
}
function pool(THREE, B, g, k, hero) {
  const y = g.y, dep = Math.min(g.depth, 1.6), wl = g.shape === 'reflecting' ? y - 0.02 : y - 0.12, inner = roundedRect(g.w, g.d, g.r, 6).map(p => [p[0] + g.x, p[1] + g.z]);
  const cw = g.shape === 'reflecting' ? 0.05 : 0.35, outer = roundedRect(g.w + 2 * cw, g.d + 2 * cw, g.r > 0 ? g.r + cw : 0, 6).map(p => [p[0] + g.x, p[1] + g.z]);
  const coping = g.shape === 'reflecting' ? 'paving' : 'trim';
  if (g.edge === 'front') { // infinity: no coping on the garden side; the water runs over a lowered weir into a channel
    const z1 = g.z + g.d / 2, x0 = g.x - g.w / 2, x1 = g.x + g.w / 2;
    B.poly(coping, THREE, [[x0 - cw, z1], [x1 + cw, z1], [x1 + cw, g.z - g.d / 2 - cw], [x0 - cw, g.z - g.d / 2 - cw]], y + 0.03, true, [[[x0, z1 - 0.001], [x0, g.z - g.d / 2], [x1, g.z - g.d / 2], [x1, z1 - 0.001]]]);
    B.quad(coping, [x0 - cw, y - 0.9, z1], [x1 + cw, y - 0.9, z1], [x1 + cw, wl - 0.005, z1], [x0 - cw, wl - 0.005, z1], [[x0, -0.9], [x1, -0.9], [x1, 0], [x0, 0]]);
    if (y > 0.3) B.box('tile', x0 - cw, y - 1.2, z1, x1 + cw, y - 0.9, z1 + 0.6);
  } else B.poly(coping, THREE, outer, y + 0.03, true, [inner.slice().reverse()]);
  B.ring(coping, outer, y - 0.25, y + 0.03);
  B.ring('tile', inner, wl - dep, y + 0.03, true);
  B.poly('tile', THREE, inner, wl - dep, true);
  B.poly('water', THREE, inner, wl, true);
}
function steps(B, K, g, hero) {
  const n = g.n, r = g.rise / n, go = g.d / n, dir = g.dir;
  for (let i = 0; i < n; i++) {
    const top = g.y + g.rise - i * r, a = i * go; // step i from the top
    let x0 = g.x - g.w / 2, x1 = g.x + g.w / 2, z0, z1;
    if (dir === 'front') { z0 = g.z - g.d / 2 + a; z1 = z0 + go; } else { z1 = g.z + g.d / 2 - a; z0 = z1 - go; }
    B.box(g.mat || 'stone', x0, g.y - 0.05, z0, x1, top, z1, new Set(['bottom']));
    if (g.lit && hero) K.add('light', new Buckets(), [(x0 + x1) / 2, top - 0.05, dir === 'front' ? z1 + 0.005 : z0 - 0.005], [g.w - 0.2, 0.025, 0.01], [1, 1, 1], 1);
  }
}

// ---------- interior (hero only, built when the camera is near) ----------
export function buildInterior(THREE, plan, B, K, opts = {}) { const it = buildInteriorShellSteps(THREE, plan, B, K, opts); let r; while (!(r = it.next()).done); return r.value; }
// the interior shell (partitions, storey plates, fixtures) in slices: one volume, or ten walls, per step
export function* buildInteriorShellSteps(THREE, plan, B, K, { v2 = false, perVolume = null } = {}) { const opts_vol = perVolume;
  const k = plan.k, fl = 'floor', fc = hex(k.frameColour); let nw = 0;
  for (const v of plan.volumes) {
    if (!v.int) continue; yield; if (opts_vol) { opts_vol.push(B.m); B.m = new Map(); } B.setVolume(v); // each volume's shell in its own meshes (smaller steps)
    const rooms = plan.rooms.filter(r => r.vol === v.id);
    for (const r of rooms) {
      if (v2 || r._out) continue; // v2 builds floors, ceilings and lighting plans itself; _out: a floor outside the camera's band
      const L = lampOf(plan, r), y = r.y;
      if (r.type !== 'landing') B.quad(fl, [r.x0, y + 0.004, r.z1], [r.x1, y + 0.004, r.z1], [r.x1, y + 0.004, r.z0], [r.x0, y + 0.004, r.z0], [[r.x0, -r.z1], [r.x1, -r.z1], [r.x1, -r.z0], [r.x0, -r.z0]], null, L);
      const ch = y + r.h - 0.004;
      if (r.type !== 'stair' && r.ceiling !== 'grid') B.quad('plaster', [r.x0, ch, r.z0], [r.x1, ch, r.z0], [r.x1, ch, r.z1], [r.x0, ch, r.z1], [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]], null, L);
      else if (r.ceiling === 'grid') B.quad('plaster', [r.x0, ch, r.z0], [r.x1, ch, r.z0], [r.x1, ch, r.z1], [r.x0, ch, r.z1], [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]], null, L);
      if (!k.heroDetail && r.ceiling !== 'grid' && r.type !== 'stair') for (let x = r.x0 + 1.0; x < r.x1 - 0.5; x += 1.8) for (let z = r.z0 + 1.0; z < r.z1 - 0.5; z += 1.8) B.box('light', x - 0.06, ch - 0.012, z - 0.06, x + 0.06, ch + 0.002, z + 0.06, new Set(['top']), L);
      // skirting along solid sides
      for (const [x0, z0, x1, z1] of [[r.x0, r.z0, r.x1, r.z0 + 0.012], [r.x0, r.z0, r.x0 + 0.012, r.z1]]) B.box('trimInt', x0, y, z0, x1, y + 0.08, z1, new Set(['bottom']), L);
    }
    // storey plates between storeys of one volume (with the stair hole)
    for (let s = 0; s < v.st - 1; s++) { const rr = rooms.filter(r => r.st === s); if (!rr.length) continue;
      const top = rr[0].y + rr[0].h + 0.25, x0 = Math.min(...rr.map(r => r.x0)), x1 = Math.max(...rr.map(r => r.x1)), z0 = Math.min(...rr.map(r => r.z0)), z1 = Math.max(...rr.map(r => r.z1));
      B.boxHole('plaster', x0, top - 0.25, z0, x1, top, z1, holesFor(plan, v, top - 0.3, top)); }
    // partition walls with door holes, lamp of the room on each side
    for (const w of plan.walls.filter(w => w.vol === v.id)) { if (++nw % 10 === 0) { yield; B.setVolume(v); }
      const dx = w.x1 - w.x0, dz = w.z1 - w.z0, len = Math.hypot(dx, dz), U = [dx / len, 0, dz / len], N = [U[2], 0, -U[0]];
      const F = { O: [w.x0 + N[0] * w.t / 2, 0, w.z0 + N[2] * w.t / 2], U, N, len };
      const ra = plan.rooms[w.ra], rb = plan.rooms[w.rb];
      // round arches in wide openings: the crown just under the wall head, springing at least 1.7 m up
      const spring = d => w.h - 0.1 - 0.06 - d.w / 2, arch = d => (k.arches === 'on' || (k.arches !== 'off' && k.interiorStyle === 'minimal')) && d.w > 1.05 && spring(d) >= 1.7;
      const holes = w.doors.map(d => ({ u0: d.at - d.w / 2, u1: d.at + d.w / 2, v0: w.y, v1: w.y + (d.tall ? w.h - 0.02 : arch(d) ? w.h - 0.1 : 2.15), sill: false }));
      if (w.glass) { for (let u = 0; u < len; u += 1.2) { const c = facePoint(F, Math.min(len, u + 0.6), w.y + w.h / 2, w.t / 2); K.add('glass', B, c, Math.abs(U[0]) > 0.5 ? [Math.min(1.19, len - u), w.h, 0.02] : [0.02, w.h, Math.min(1.19, len - u)], null, 0); K.add('metal', B, facePoint(F, u, w.y + w.h / 2, w.t / 2), Math.abs(U[0]) > 0.5 ? [0.04, w.h, 0.06] : [0.06, w.h, 0.04], fc); } continue; }
      B.lamp = lampOf(plan, rb);
      for (const d of w.doors) if (arch(d) && !d.tall) archInfill(THREE, B, F, d.at, d.w, w.y + spring(d), w.t);
      wallFace(B, F, { ua: 0, ub: len, v0: w.y, v1: w.y + w.h, t: w.t, holes, outer: 'plaster', inner: 'plaster', innerLamp: () => lampOf(plan, ra), capA: false, capB: false });
      B.lamp = [0, 0, 0, 0];
    }
  }
  if (k.heroDetail) for (const v of plan.volumes) if (v.int) { const rs = plan.rooms.filter(r => r.vol === v.id && !r._out), ws = plan.walls.filter(w => w.vol === v.id);
    for (let i = 0; i < rs.length; i += 4) { yield 'detail'; B.setVolume(v); interiorDetail(B, K, plan, v, rs.slice(i, i + 4), lampOf, k, null, v2, []); }
    for (let i = 0; i < ws.length; i += 6) { yield 'detail'; B.setVolume(v); interiorDetail(B, K, plan, v, [], lampOf, k, null, v2, ws.slice(i, i + 6)); } } // four rooms, or six walls of doors and frames, per step
  // fixtures
  const MAP = { tileInt: 'tileInt', mirror: 'mirror', fabric: 'fabric', lightpanel: 'light', glass: 'glass', cabinet: 'cabinet', worktop: 'worktop', stone: 'trim', dark: 'dark', white: 'white', metal: 'metalInt', tile: 'tile', timber: 'timberInt', stairstep: 'timberInt', plasterbox: 'plaster', lightpanel: 'light' };
  for (const f of v2 ? [] : plan.fixtures) {
    const v = plan.volumes[f.vol]; B.setVolume(v); const L = lampOf(plan, plan.rooms[f.room]);
    if (f.mat === 'glass') { const [x0, y0, z0, x1, y1, z1] = f.b; K.add('glass', B, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], null, 0); continue; }
    const key = MAP[f.mat] || 'plaster', [x0, y0, z0, x1, y1, z1] = f.b;
    if (f.cyl) B.cyl(key, (x0 + x1) / 2, (z0 + z1) / 2, Math.min(x1 - x0, z1 - z0) / 2, y0, y1, 14, L);
    else if (f.hole) { const old = B.lamp; B.lamp = L; B.boxHole(key, x0, y0, z0, x1, y1, z1, { x0: f.hole[0], z0: f.hole[1], x1: f.hole[2], z1: f.hole[3] }); B.lamp = old; }
    else if (f.bevel && k.heroDetail) B.bevelBox(key, x0, y0, z0, x1, y1, z1, f.bevel, L);
    else B.box(key, x0, y0, z0, x1, y1, z1, null, L);
  }
  B.setIdentity();
  return { B, K };
}

// ---------- low and far: one vertex-coloured mesh ----------
export function buildBlocks(THREE, plan, { windows = true } = {}) {
  const k = plan.k, B = new Buckets(), wall = k.wallMat === 'concrete' || k.wallMat === 'panel' ? hex(k.concreteTone) : k.wallMat === 'stone' ? hex('#b8a98f') : k.wallMat === 'timber' ? hex('#8a6a4a') : hex(k.wallColour);
  const glass = hex('#39444b'), roof = hex(k.roofColour), paving = hex(k.paving), water = hex('#3f7f95');
  for (const v of plan.volumes) {
    B.setVolume(v);
    const glz = plan.openings.filter(o => o.vol === v.id).reduce((s, o) => s + (o.u1 - o.u0) * (o.v1 - o.v0), 0) / Math.max(1, 2 * (v.w + v.d) * v.h);
    const mix = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);
    B.col = v.kind === 'glass' || v.kind === 'prism' ? [...glass, 0.5] : v.kind === 'post' ? [0.05, 0.05, 0.05, 0] : [...mix(wall, glass, windows ? 0 : Math.min(0.6, glz)), 0];
    if (v.kind === 'slab' && (v.r > 0.02 || v.notch)) { const lp = roundedRect(v.w, v.d, v.r, 2, v.notch, v.nw, v.nx); B.poly('vc', THREE, lp, v.h, true); B.ring('vc', lp, 0, v.h); B.poly('vc', THREE, lp, 0, false); }
    else if (v.kind === 'cyl') { const lp = circle(v.w / 2, 8); B.ring('vc', lp, 0, v.h); B.poly('vc', THREE, lp, v.h, true); }
    else if (v.kind === 'ramp') ramp(B, v, 'vc');
    else if (v.kind === 'glass' && v.r > 0.02) { const lp = roundedRect(v.w, v.d, v.r, 2); B.ring('vc', lp, 0, v.h); }
    else B.box('vc', -v.w / 2, 0, -v.d / 2, v.w / 2, v.h, v.d / 2, v.kind === 'glass' ? new Set(['top', 'bottom']) : null);
    if (v.kind === 'box' && ['gable', 'hip', 'mono', 'mansard', 'barrel'].includes(v.roof)) { B.col = [...roof, 0]; const tmp = new Buckets(); tmp.setVolume(v); pitched(THREE, tmp, v, k, 'r', null, 0, 0.2); copyAs(tmp, B, 'vc', B.col); }
    if (windows && v.kind === 'box') for (const o of plan.openings.filter(o => o.vol === v.id && o.kind !== 'passage')) {
      const F = faceFrame(v, o.face), e = -0.03; B.col = [...glass, o.lit ? 1 : 0.5];
      B.quad('vc', facePoint(F, o.u0, o.v0, e), facePoint(F, o.u1, o.v0, e), facePoint(F, o.u1, o.v1, e), facePoint(F, o.u0, o.v1, e), [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }
  B.setIdentity();
  if (windows) for (const g of plan.garden) {
    if (g.type === 'pool') { B.col = [...water, g.lit || 0]; B.box('vc', g.x - g.w / 2, g.y - 0.2, g.z - g.d / 2, g.x + g.w / 2, g.y - 0.05, g.z + g.d / 2, new Set(['bottom'])); }
    if (g.type === 'terrace') { B.col = [...paving, 0]; B.box('vc', g.x0, g.y - 0.4, g.z0, g.x1, g.y - 0.06, g.z1, new Set(['bottom'])); }
  }
  for (const g of plan.garden) if (g.type === 'plinth') { B.col = [...paving, 0]; B.setVolume({ x: g.x, y: 0, z: g.z, rot: g.rot }); B.box('vc', -g.w / 2, g.y0, -g.d / 2, g.w / 2, g.y1, g.d / 2, new Set(['top', 'bottom'])); B.setIdentity(); }
  return B;
}
function copyAs(src, dst, key, col) { for (const [kk, b] of src.m) { const d = dst.get(key), base = d.vc; for (let i = 0; i < b.vc; i++) { d.p.push(b.p[3 * i], b.p[3 * i + 1], b.p[3 * i + 2]); d.n.push(b.n[3 * i], b.n[3 * i + 1], b.n[3 * i + 2]); d.uv.push(0, 0); d.st.push(0); d.lp.push(0, 0, 0, 0); d.col.push(...col); d.vc++; } for (const ix of b.idx) d.idx.push(base + ix); } }
export { hex };
