// Paving: one ground pattern with kinds: herringbone and stretcher brick, granite setts in courses, fan-laid cobbles (the scallops of Amsterdam and Lisbon), square slabs, Cycladic flagstones with whitewashed joints, gravel, and stepping stones in gravel; kerbs along the front or every edge, a gully grate or a central channel. build(p, lod, { area: [[x, z],...] }) or pave(p, area, lod), the area in the item's own metres. Every stone is its own small mesh (a bevelled, domed top on short sides, about 20 to 40 triangles) sunk into a bed that is the joint, so the joints read as recessed lines in any light. Imperfection is realism: stones settle and tilt, colours mix across three roles, slabs crack, one goes missing and moss creeps into the joints when nobody looks after it.
import { stonePhoto } from './stone-photo.js';
import { Part, FP, T, TAU, lerp, clamp, num, en, col, int, rngOf, hash32, defaultsOf, validateWith, variantWith, lodOf, surface, mixHex, shadeHex } from './kit.js';

export const PATTERNS = ['herringbone', 'stretcher', 'setts', 'fan', 'slabs', 'flags', 'gravel', 'stepping'];
export const schema = {
  pattern:  en('herringbone', PATTERNS, 'the pattern: herringbone brick, stretcher brick, granite setts in courses, fan-laid cobbles, square slabs, irregular flagstones, gravel, stepping stones in gravel'),
  width:    num(3, 0.6, 30, 'width of the patch, when no area is drawn', { unit: 'm', vary: 0 }),
  depth:    num(2, 0.6, 30, 'depth of the patch, when no area is drawn', { unit: 'm', vary: 0 }),
  unit:     num(0.2, 0.025, 1.2, 'the stone: a brick\'s length, a sett\'s side, a slab\'s side, a flagstone\'s size, a pebble', { unit: 'm', vary: 0.1 }),
  joint:    num(0.008, 0.002, 0.07, 'joint width', { unit: 'm', vary: 0.2 }),
  angle:    num(0, 0, 90, 'the pattern turned against the patch (herringbone in a street: 45)', { unit: 'deg', vary: 0 }),
  relief:   num(0.4, 0, 1, 'how domed and worn round each stone is', { vary: 0.3 }),
  stoneMat: en('brick', ['brick', 'granite', 'basalt', 'limestone', 'marble', 'concrete'], 'the stones'),
  colorStone:  col('#7a3e2b', 'the stones'),
  colorStone2: col('#55291f', 'a second colour mixed in'),
  jointMat: en('sand', ['sand', 'mortar', 'whitewash'], 'the joints: swept sand, mortar, or whitewash (Cycladic)'),
  colorJoint:  col('#8e8576', 'the joints and the bed (gravel: the gravel)'),
  kerb:     en('none', ['none', 'front', 'all'], 'a kerb along the front edge or every edge'),
  kerbMat:  en('granite', ['granite', 'concrete', 'whitewash'], 'the kerb'),
  kerbH:    num(0.12, 0.02, 0.25, 'how far the kerb stands above the paving', { unit: 'm', vary: 0.15 }),
  drain:    en('none', ['none', 'grate', 'channel'], 'a gully grate by the kerb (or in the middle), or a channel down the middle'),
  age:      num(0.4, 0, 1, 'age: stones settle, edges wear round, colours dull', { vary: 0.4 }),
  care:     num(0.7, 0, 1, 'care: 1 kept, 0 let go (moss in the joints, cracked slabs, a stone missing)', { vary: 0.3 }),
  seed:     int(1, 1, 999, 'which one of many', { vary: 0 }),
};
export const meta = { id: 'furniture-paving', label: 'Paving', family: 'furniture', tags: ['paving', 'ground', 'herringbone', 'brick', 'setts', 'cobbles', 'cobblestones', 'flagstones', 'slabs', 'gravel', 'stepping stones', 'kerb', 'drain', 'street', 'square', 'path'], note: 'One ground pattern with kinds: brick, setts, fan cobbles, slabs, flagstones, gravel, stepping stones; kerbs and drains; fills a patch or a drawn area.' };

const STONE = { brick: 'brick', granite: 'stone', basalt: 'stone', limestone: 'stone', marble: 'marble', concrete: 'stone' };
// the photographed stone laid under a paving's fitted colours: setts and kerbs the grey of Rock 01, flags the fine-pitted cream of Worn Rock, the joints' swept sand the grit of Gravel Road; brick, marble and concrete keep their library material
const PHOTO = { granite: 'granite', basalt: 'granite', limestone: 'travertine' };
export const materials = (p) => {
  const g = clamp(p.age * (1.2 - 0.4 * p.care), 0, 1), moss = g * (1 - p.care), s = STONE[p.stoneMat], dull = (c) => mixHex(c, '#7a766d', g * 0.18);
  const ph = (spec, id, mix) => (id ? stonePhoto(spec, id, mix, p.age, p.care) : spec), ps = PHOTO[p.stoneMat];
  const joint0 = p.jointMat === 'whitewash' ? surface('whitewash', mixHex(p.colorJoint, '#a9a597', moss * 0.6), p.age, p.care) : surface('stone', mixHex(p.colorJoint, '#4f5a37', moss * 0.55), p.age, p.care), joint = p.jointMat === 'sand' ? ph(joint0, 'sand', 0.6) : joint0;
  return { pave: ph(surface(s, dull(p.colorStone), p.age, p.care), ps, 0.75), pave2: ph(surface(s, dull(p.colorStone2), p.age, p.care), ps, 0.75), pave3: ph(surface(s, dull(shadeHex(mixHex(p.colorStone, p.colorStone2, 0.4), 1.14)), p.age, p.care), ps, 0.75), joint,
    kerb: p.kerbMat === 'whitewash' ? surface('whitewash', '#f2efe8', p.age, p.care) : ph(surface('stone', p.kerbMat === 'granite' ? '#6c6a65' : '#83807a', p.age, p.care), p.kerbMat === 'granite' ? 'granite' : null, 0.8),
    grate: surface('iron', '#2a2827', p.age, p.care), soil: { id: 'rubber', overrides: { color: '#0f0e0d', color2: '#171513' } } };
};

// ---------------------------------------------------------------- 2D polygons in (x, z), counter-clockwise with x right and z up
const area2 = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const ccw = (P) => (area2(P) < 0 ? P.slice().reverse() : P);
const centroid = (P) => { let x = 0, z = 0; for (const q of P) { x += q[0]; z += q[1]; } return [x / P.length, z / P.length]; };
const isConvex = (P) => { let sg = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length], cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(cr) < 1e-12) continue; const s = Math.sign(cr); if (sg && s !== sg) return false; sg = s; } return true; };
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** keep the part of P with nx x + nz z <= d */
function clipHalf(P, nx, nz, d) {
  const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = nx * a[0] + nz * a[1] - d, db = nx * b[0] + nz * b[1] - d; if (da <= 0) out.push(a); if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
  return out;
}
/** P clipped by a convex counter-clockwise C */
function clipConvex(P, C) { let o = P; for (let i = 0; i < C.length && o.length >= 3; i++) { const a = C[i], b = C[(i + 1) % C.length], nx = b[1] - a[1], nz = -(b[0] - a[0]); o = clipHalf(o, nx, nz, nx * a[0] + nz * a[1]); } return o.length >= 3 ? o : []; }
/** drop repeated and collinear corners (clipping leaves them; an inset of a corner a micrometre long shoots off) */
function clean(P) {
  let Q = P.filter((q, i) => { const r = P[(i + 1) % P.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-4; });
  Q = Q.filter((q, i) => { const a = Q[(i - 1 + Q.length) % Q.length], c = Q[(i + 1) % Q.length]; return Math.abs((q[0] - a[0]) * (c[1] - q[1]) - (q[1] - a[1]) * (c[0] - q[0])) > 1e-9; });
  return Q;
}
/** a convex counter-clockwise polygon moved in by d on every edge, as the same corners (a mitre); null when a short edge would collapse or a corner leave the original */
function miter(P0, d) {
  const P = clean(P0), n = P.length; if (n < 3) return P0;
  const L = P.map((a, i) => { const b = P[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1, nx = -ez / l, nz = ex / l; return [nx, nz, nx * a[0] + nz * a[1] + d]; }), out = [];
  for (let i = 0; i < n; i++) { const A = L[(i - 1 + n) % n], B = L[i], det = A[0] * B[1] - A[1] * B[0]; if (Math.abs(det) < 1e-9) { out.push(P[i]); continue; } out.push([(A[2] * B[1] - A[1] * B[2]) / det, (A[0] * B[2] - A[2] * B[0]) / det]); }
  const a0 = area2(P), a1 = area2(out); if (a1 <= 0 || a1 > a0 || !isConvex(out) || out.some((q) => L.some((l) => l[0] * q[0] + l[1] * q[1] < l[2] - d - 1e-6))) return null;
  return out;
}
/** a convex counter-clockwise polygon moved in by d: the intersection of its edges' half-planes, so short edges simply vanish (a joint between Voronoi flagstones) */
function inset(P, d) {
  let Q = P; for (let i = 0; i < P.length && Q.length >= 3; i++) { const a = P[i], c = P[(i + 1) % P.length], ex = c[0] - a[0], ez = c[1] - a[1], l = Math.hypot(ex, ez); if (l < 1e-6) continue; const nx = -ez / l, nz = ex / l; Q = clipHalf(Q, -nx, -nz, -(nx * a[0] + nz * a[1] + d)); }
  return Q.length >= 3 ? clean(Q) : null;
}
/** ear clipping of a simple counter-clockwise polygon -> triangles [a, b, c] */
export function earcut(P) {
  const idx = P.map((_, i) => i), tris = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (p, a, b, c) => cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k - 1 + idx.length) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length], a = P[i0], b = P[i1], c = P[i2];
      if (cr(a, b, c) <= 1e-12) continue;
      if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && inside(P[j], a, b, c))) continue;
      tris.push([a, b, c]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) tris.push(idx.map((i) => P[i]));
  return tris;
}

// ---------------------------------------------------------------- the patterns: tiles in pattern space (u, v), metres, before the joint is taken off
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
function tiles(p, box, rng) {
  const [umin, vmin, umax, vmax] = box, U = p.unit, out = [];
  if (p.pattern === 'stretcher') { const w = U / 2; for (let j = Math.floor(vmin / w) - 1; j <= Math.ceil(vmax / w); j++) { const off = (j & 1) * U / 2; for (let i = Math.floor((umin - off) / U) - 1; i <= Math.ceil((umax - off) / U); i++) out.push({ poly: rect(off + i * U, j * w, off + (i + 1) * U, (j + 1) * w) }); } }
  else if (p.pattern === 'herringbone') {
    const w = U / 2, a = umin / w, b = vmin / w, c = umax / w, d = vmax / w;
    for (let s = Math.floor((a - d) / 4) - 2; s <= Math.ceil((c - b) / 4) + 2; s++) for (let n = Math.floor((a + b) / 2) - 3; n <= Math.ceil((c + d) / 2) + 3; n++) {
      const x = n + 2 * s, y = n - 2 * s; if (x > c + 1 || x + 2 < a - 1 || y > d + 1 || y + 3 < b - 1) continue;
      out.push({ poly: rect(x * w, y * w, (x + 2) * w, (y + 1) * w) }); out.push({ poly: rect(x * w, (y + 1) * w, (x + 1) * w, (y + 3) * w) });
    }
  } else if (p.pattern === 'setts') {
    for (let j = Math.floor(vmin / U) - 1; j <= Math.ceil(vmax / U); j++) { let u = umin - U * (1 + rng()); while (u < umax + U) { const l = U * (0.8 + 0.55 * rng()); out.push({ poly: rect(u, j * U, u + l, (j + 1) * U) }); u += l; } }
  } else if (p.pattern === 'slabs') {
    for (let j = Math.floor(vmin / U) - 1; j <= Math.ceil(vmax / U); j++) for (let i = Math.floor(umin / U) - 1; i <= Math.ceil(umax / U); i++) out.push({ poly: rect(i * U, j * U, (i + 1) * U, (j + 1) * U), slab: true });
  } else if (p.pattern === 'fan') {
    // fish-scale fans: centres on a staggered lattice; a point belongs to the latest row whose circle holds it; each fan is laid in concentric arcs
    const R = clamp(U * 13, 0.7, 2.4), C = [];
    for (let j = Math.floor(vmin / R) - 2; j <= Math.ceil(vmax / R) + 2; j++) for (let i = Math.floor(umin / (2 * R)) - 2; i <= Math.ceil(umax / (2 * R)) + 2; i++) C.push([i * 2 * R + (j & 1) * R, j * R]);
    const owner = (x, y) => { let best = -1, bv = -1e9; for (let k = 0; k < C.length; k++) { const c = C[k]; if (c[1] > bv && (x - c[0]) ** 2 + (y - c[1]) ** 2 <= R * R) { bv = c[1]; best = k; } } return best; };
    for (let k = 0; k < C.length; k++) {
      const c = C[k]; if (c[0] + R < umin || c[0] - R > umax || c[1] - R > vmax || c[1] + R < vmin) continue;
      for (let ring = 1; ring * U < R; ring++) {
        const r0 = ring * U, r1 = Math.min(R, r0 + U), rm = (r0 + r1) / 2, n = Math.max(3, Math.round(TAU * rm / (U * 1.05))), ph = rng() * TAU / n;
        for (let s = 0; s < n; s++) {
          const a0 = ph + TAU * s / n, a1 = ph + TAU * (s + 1) / n, am = (a0 + a1) / 2, mx = c[0] + Math.cos(am) * rm, my = c[1] + Math.sin(am) * rm;
          if (mx < umin - U || mx > umax + U || my < vmin - U || my > vmax + U || owner(mx, my) !== k) continue;
          out.push({ poly: [[c[0] + Math.cos(a0) * r0, c[1] + Math.sin(a0) * r0], [c[0] + Math.cos(a1) * r0, c[1] + Math.sin(a1) * r0], [c[0] + Math.cos(a1) * r1, c[1] + Math.sin(a1) * r1], [c[0] + Math.cos(a0) * r1, c[1] + Math.sin(a0) * r1]] });
        }
      }
    }
  } else if (p.pattern === 'flags') {
    // Voronoi cells of a jittered grid: irregular flagstones, each convex
    const i0 = Math.floor(umin / U) - 2, i1 = Math.ceil(umax / U) + 2, j0 = Math.floor(vmin / U) - 2, j1 = Math.ceil(vmax / U) + 2, S = new Map(), site = (i, j) => { const k = i + ',' + j; let s = S.get(k); if (!s) { const r = rngOf(hash32('flag', p.seed, i, j)); s = [(i + 0.5 + (r() - 0.5) * 0.75) * U, (j + 0.5 + (r() - 0.5) * 0.75) * U]; S.set(k, s); } return s; };
    for (let j = j0 + 1; j < j1; j++) for (let i = i0 + 1; i < i1; i++) {
      const s = site(i, j); let P = rect(s[0] - 2 * U, s[1] - 2 * U, s[0] + 2 * U, s[1] + 2 * U);
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { if (!di && !dj) continue; const q = site(i + di, j + dj), nx = q[0] - s[0], nz = q[1] - s[1], l = Math.hypot(nx, nz); P = clipHalf(P, nx / l, nz / l, (nx * (q[0] + s[0]) + nz * (q[1] + s[1])) / (2 * l)); if (P.length < 3) break; }
      if (P.length >= 3) out.push({ poly: P });
    }
  } else if (p.pattern === 'stepping') {
    const long = umax - umin >= vmax - vmin, L0 = long ? umin : vmin, L1 = long ? umax : vmax, mid = long ? (vmin + vmax) / 2 : (umin + umax) / 2;
    for (let t = L0 + U * 0.9, k = 0; t < L1 - U * 0.6; t += U * (2.2 + 0.5 * rng()), k++) {
      const r = U * (0.75 + 0.2 * rng()), off = (k & 1 ? 1 : -1) * U * 0.35 + (rng() - 0.5) * U * 0.2, cx = long ? t : mid + off, cz = long ? mid + off : t, n = 9, P = [];
      for (let q = 0; q < n; q++) { const a = TAU * q / n + rng() * 0.2, rr = r * (0.8 + 0.25 * rng()) * (q % 2 ? 1 : 0.93); P.push([cx + Math.cos(a) * rr * 1.15, cz + Math.sin(a) * rr * 0.9]); }
      out.push({ poly: P, step: true });
    }
  }
  return out;
}

/** one stone: a convex polygon (counter-clockwise, x z) as a short prism with a bevelled, domed top; y0 its sunk foot, h its top; dy and slopes settle it */
export function stone(b, P0, { y0 = -0.012, h, bev, dome, part, dy = 0, sx = 0, sz = 0, lod = 0 }) {
  const P = clean(P0); if (P.length < 3) return;
  const c = centroid(P), inr = Math.max(0.004, Math.min(...P.map((a, i) => { const q = P[(i + 1) % P.length], ex = q[0] - a[0], ez = q[1] - a[1], l = Math.hypot(ex, ez) || 1; return Math.abs((c[0] - a[0]) * ez - (c[1] - a[1]) * ex) / l; })));
  const bv = Math.min(bev, inr * 0.45), top = (q, y) => [q[0], y + dy + sx * (q[0] - c[0]) + sz * (q[1] - c[1]), q[1]];
  const same = (R, k) => (R && R.length === P.length ? R : P.map((q) => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]));
  const ring2 = bv > 0.0005 ? same(miter(P, bv), 1 - bv / inr) : P, ring3 = dome > 0.0005 ? same(miter(ring2, Math.min(inr * 0.35, inr - bv)), 0.62) : null;
  const rows = [(q) => [q[0], y0, q[1]]];
  rows.push((q, i) => top(ring2[i], h)); if (ring3 && lod === 0) rows.push((q, i) => top(ring3[i], h + dome * 0.8));
  rows.push(() => top(c, h + dome));
  b.grid(rows.length, P.length, (i, j) => rows[i](P[j], j), { closed: true, part, shade: 0.5, crease: 0.75, out: [c[0], y0 - 1, c[1]] });
}
/** a flat convex polygon facing up at height y (the bed, a pit) */
export function flat(b, tri, y, part) { b.grid(2, 2, (i, j) => { const q = [[tri[0], tri[2]], [tri[1], tri[2]]][i][j]; return [q[0], y, q[1]]; }, { part, shade: 0.5, out: [tri[0][0], y - 1, tri[0][1]] }); }

/** a gully grate at (x, z) turned by ang: a cast frame, bars, the dark pit under them (the lines' kerbs and gutters use it too) */
export function grate(b, x, z, ang = 0, y = 0.016) {
  b.at(T.chain(T.move(x, 0, z), T.rotY(ang)), () => {
    const W = 0.42, L = 0.6; b.box({ c: [0, -0.06, 0], s: [W - 0.04, 0.12, L - 0.04], round: 0.01, seg: 1, part: FP.soil, shade: 0.2 });
    for (const s of [-1, 1]) { b.box({ c: [s * (W / 2 - 0.02), y - 0.02, 0], s: [0.04, 0.04, L], round: 0.006, seg: 1, part: FP.grate, shade: 0.5 }); b.box({ c: [0, y - 0.02, s * (L / 2 - 0.02)], s: [W, 0.04, 0.04], round: 0.006, seg: 1, part: FP.grate, shade: 0.5 }); }
    for (let k = 0; k < 9; k++) b.box({ c: [0, y - 0.018, lerp(-L / 2 + 0.07, L / 2 - 0.07, k / 8)], s: [W - 0.06, 0.03, 0.016], round: 0.004, seg: 1, part: FP.grate, shade: 0.5 });
  });
}

/**
 * Pave an area: params (validated), area [[x, z], ...] in metres (null: the width x depth rectangle), lod 0..2. Returns a Part (not finished).
 */
export function draw(b, p, lod = 0, o = {}) {
  const rng = rngOf(hash32('paving', p.pattern, p.seed)), letGo = 1 - p.care, g = clamp(p.age * (1.2 - 0.4 * p.care), 0, 1);
  const A = ccw(o.area && o.area.length >= 3 ? o.area.map((q) => [+q[0], +q[1]]) : rect(-p.width / 2, -p.depth / 2, p.width / 2, p.depth / 2)), convex = isConvex(A);
  const th = p.angle * Math.PI / 180, ca = Math.cos(th), sa = Math.sin(th), toW = (q) => [q[0] * ca - q[1] * sa, q[0] * sa + q[1] * ca], toP = (q) => [q[0] * ca + q[1] * sa, -q[0] * sa + q[1] * ca];
  let umin = 1e9, vmin = 1e9, umax = -1e9, vmax = -1e9; for (const q of A) { const [u, v] = toP(q); umin = Math.min(umin, u); umax = Math.max(umax, u); vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); }
  let xmin = 1e9, zmin = 1e9, xmax = -1e9, zmax = -1e9; for (const q of A) { xmin = Math.min(xmin, q[0]); xmax = Math.max(xmax, q[0]); zmin = Math.min(zmin, q[1]); zmax = Math.max(zmax, q[1]); }
  const bedY = 0.004, gravelBed = p.pattern === 'gravel' || p.pattern === 'stepping';
  // the bed: the joint material under everything (gravel for gravel and stepping stones)
  for (const t of earcut(A)) flat(b, t, bedY, FP.joint);

  // what the stones keep clear of: the kerb, a grate, the channel
  const kw = p.kerbMat === 'granite' ? 0.2 : 0.14, edges = [];
  if (p.kerb !== 'none') { if (p.kerb === 'all') for (let i = 0; i < A.length; i++) edges.push([A[i], A[(i + 1) % A.length]]); else { let best = null, bl = -1; for (let i = 0; i < A.length; i++) { const a = A[i], c = A[(i + 1) % A.length], mz = (a[1] + c[1]) / 2, l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (mz * 4 + l > bl) { bl = mz * 4 + l; best = [a, c]; } } edges.push(best); } }
  const grates = [], chan = p.drain === 'channel' ? { long: xmax - xmin >= zmax - zmin, mid: 0, w: 0.34 } : null;
  if (chan) chan.mid = chan.long ? (zmin + zmax) / 2 : (xmin + xmax) / 2;
  if (p.drain === 'grate') {
    if (edges.length) { const [a, c] = edges[0], l = Math.hypot(c[0] - a[0], c[1] - a[1]), ex = (c[0] - a[0]) / l, ez = (c[1] - a[1]) / l, nx = -ez, nz = ex; for (let k = 0, n = Math.max(1, Math.floor(l / 8)); k < n; k++) { const t = (k + 0.5) / n * l; grates.push({ x: a[0] + ex * t + nx * (kw + 0.24), z: a[1] + ez * t + nz * (kw + 0.24), ang: Math.atan2(ex, ez) }); } }
    else { const c = centroid(A); grates.push({ x: c[0], z: c[1], ang: 0 }); }
  }
  const clear = (x, z) => {
    for (const gr of grates) { const dx = x - gr.x, dz = z - gr.z, s = Math.sin(gr.ang), c = Math.cos(gr.ang), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < 0.24 && Math.abs(lz) < 0.34) return false; }
    if (chan && Math.abs((chan.long ? z : x) - chan.mid) < chan.w / 2) return false;
    for (const [a, c] of edges) { const ex = c[0] - a[0], ez = c[1] - a[1], l2 = ex * ex + ez * ez, t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / l2, 0, 1), d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); if (d < kw * 0.9) return false; }
    return true;
  };

  // the stones
  const U = p.unit, h = p.pattern === 'slabs' ? 0.016 : p.pattern === 'flags' ? 0.02 : p.pattern === 'stepping' ? 0.045 : p.pattern === 'setts' || p.pattern === 'fan' ? 0.028 : 0.022;
  const domeK = p.pattern === 'setts' || p.pattern === 'fan' ? 0.16 : p.pattern === 'stepping' ? 0.08 : p.pattern === 'flags' ? 0.04 : p.pattern === 'slabs' ? 0 : 0.06;
  const roleOf = () => { const r = rng(); return r < 0.56 ? FP.pave : r < 0.86 ? FP.pave2 : FP.pave3; };
  let count = 0;
  for (const t of tiles(p, [umin, vmin, umax, vmax], rng)) {
    let P = ccw(t.poly.map(toW)); const c0 = centroid(P);
    if (!convex) { if (!P.every((q) => inPoly(q[0], q[1], A))) continue; } else { P = clipConvex(P, A); if (!P.length || area2(P) < U * U * 0.02) continue; }
    const c = centroid(P); if (!clear(c[0], c[1]) || !clear(c0[0], c0[1])) continue;
    if (letGo > 0.55 && rng() < (letGo - 0.55) * 0.08) continue;   // a stone gone
    P = inset(P, p.joint / 2); if (!P || P.length < 3 || area2(P) <= 1e-6) continue;
    const settle = 0.003 + 0.01 * g * (0.4 + letGo), dy = (rng() - 0.5) * 2 * settle, sx = (rng() - 0.5) * 0.04 * (0.3 + g), sz = (rng() - 0.5) * 0.04 * (0.3 + g);
    const r = Math.sqrt(Math.abs(area2(P))), bev = Math.min(0.012, r * (0.04 + 0.06 * p.relief * (0.6 + g))), dome = r * domeK * p.relief * (0.7 + 0.5 * g);
    if (t.slab && letGo > 0.3 && rng() < (letGo - 0.3) * 0.5) {   // a cracked slab: two halves, one sunk
      const a = rng() * Math.PI, nx = Math.cos(a), nz = Math.sin(a), d = nx * c[0] + nz * c[1] + (rng() - 0.5) * r * 0.3;
      for (const [Q, k] of [[clipHalf(P, nx, nz, d - 0.002), 0], [clipHalf(P, -nx, -nz, -d - 0.002), 1]]) if (Q.length >= 3) stone(b, Q, { h, bev, dome, part: roleOf(), dy: dy - k * 0.006, sx: sx + k * 0.02, sz, lod });
      count += 2; continue;
    }
    stone(b, P, { h, bev, dome, part: t.step ? FP.pave : roleOf(), dy, sx, sz, lod }); count++;
  }
  // gravel: pebbles over the bed (fewer at a lower tier and between stepping stones)
  if (gravelBed && lod < 2) {
    const ar = Math.abs(area2(A)), per = (p.pattern === 'gravel' ? 90 : 40) * (lod ? 0.4 : 1), n = Math.min(14000, Math.round(ar * per)), pr = p.pattern === 'gravel' ? Math.max(0.012, U * 0.5) : 0.016;
    for (let k = 0; k < n; k++) { const x = lerp(xmin, xmax, rng()), z = lerp(zmin, zmax, rng()); if (!inPoly(x, z, A) || !clear(x, z)) continue; const s = pr * (0.6 + 0.8 * rng()), y = bedY + s * 0.25; b.at(T.chain(T.move(x, y, z), T.rotY(rng() * TAU)), () => b.blob({ c: [0, 0, 0], r: [s, s * (0.45 + 0.25 * rng()), s * (0.7 + 0.3 * rng())], seg: 5, rings: 3, part: roleOf(), shade: 0.5 })); count++; }
  }
  // kerbs: stones a metre long (granite) or half a metre (concrete) along each edge, set just inside it, their tops rounded
  for (const [a, c] of edges) {
    const ex = c[0] - a[0], ez = c[1] - a[1], l = Math.hypot(ex, ez), seg = p.kerbMat === 'granite' ? 1.0 : 0.5, n = Math.max(1, Math.round(l / seg)), ang = Math.atan2(ex, ez), nx = -ez / l, nz = ex / l, H = p.kerbH + 0.12;
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = a[0] + ex * t + nx * kw / 2, z = a[1] + ez * t + nz * kw / 2, wob = (rng() - 0.5) * 0.012 * (0.3 + letGo);
      b.at(T.chain(T.move(x, p.kerbH - H / 2 + wob, z), T.rotY(ang + (rng() - 0.5) * 0.01 * letGo)), () => b.box({ c: [0, 0, 0], s: [kw, H, l / n - 0.008], round: Math.min(0.03, kw * 0.2), seg: 2, part: FP.kerb, shade: 0.5 })); }
  }
  // gully grates: a cast frame, bars, the dark pit under them
  for (const gr of grates) grate(b, gr.x, gr.z, gr.ang);
  // the channel: a dished strip of the kerb's stone down the middle, inside the area
  if (chan) {
    const L0 = chan.long ? xmin : zmin, L1 = chan.long ? xmax : zmax, step = 0.25, at = (s, w) => (chan.long ? [s, chan.mid + w] : [chan.mid + w, s]);
    let run = []; const flush = () => { if (run.length >= 2) b.grid(5, run.length, (i, j) => { const w = lerp(-chan.w / 2, chan.w / 2, i / 4), q = at(run[j], w); return [q[0], bedY + 0.014 - 0.03 * (1 - (2 * i / 4 - 1) ** 2), q[1]]; }, { part: FP.kerb, shade: 0.5, crease: 0.9, out: [0, -5, 0] }); run = []; };
    for (let s = L0; s <= L1 + 1e-6; s += step) { const q1 = at(s, -chan.w / 2), q2 = at(s, chan.w / 2); if (inPoly(q1[0], q1[1], A) && inPoly(q2[0], q2[1], A)) run.push(s); else flush(); }
    flush();
  }
  b.socket('centre', [0, 0.02, 0]);
  b.stones = count;
  return b;
}
export function build(p, lod = 0, o = {}) { return draw(new Part(), p, lod, o).finish(); }
/* area [[x, z],...] in the item's own metres (its centroid is a good origin) */
export const pave = (params, area, lod = 0) => build(validate(params), lod, { area });

export const PRESETS = {
  'herringbone brick, Amsterdam': { pattern: 'herringbone', unit: 0.2, joint: 0.006, angle: 45, relief: 0.35, stoneMat: 'brick', colorStone: '#6e3527', colorStone2: '#4a2621', colorJoint: '#7f786b', kerb: 'front', kerbMat: 'granite', drain: 'grate', age: 0.55, care: 0.6 },
  'stretcher brick, red': { pattern: 'stretcher', unit: 0.21, joint: 0.007, angle: 0, relief: 0.3, stoneMat: 'brick', colorStone: '#8c4630', colorStone2: '#6a3326', colorJoint: '#a09583', age: 0.3, care: 0.8 },
  'granite setts in courses': { pattern: 'setts', unit: 0.11, joint: 0.012, relief: 0.6, stoneMat: 'granite', colorStone: '#5e5c58', colorStone2: '#4a4845', colorJoint: '#45403a', kerb: 'front', kerbMat: 'granite', drain: 'channel', age: 0.65, care: 0.5 },
  'fan-laid cobbles': { pattern: 'fan', unit: 0.09, joint: 0.011, relief: 0.7, stoneMat: 'basalt', colorStone: '#4a4947', colorStone2: '#625f59', colorJoint: '#544e44', age: 0.6, care: 0.55 },
  'square slabs, pavement': { pattern: 'slabs', unit: 0.3, joint: 0.006, relief: 0, stoneMat: 'concrete', colorStone: '#76736c', colorStone2: '#67645e', colorJoint: '#57544e', kerb: 'front', kerbMat: 'concrete', drain: 'grate', age: 0.5, care: 0.45 },
  'Cycladic flagstones, whitewashed joints': { pattern: 'flags', unit: 0.5, joint: 0.04, relief: 0.35, stoneMat: 'limestone', colorStone: '#67645d', colorStone2: '#7a766d', jointMat: 'whitewash', colorJoint: '#f1eee7', kerb: 'front', kerbMat: 'whitewash', kerbH: 0.1, age: 0.45, care: 0.75 },
  'gravel path': { pattern: 'gravel', unit: 0.025, relief: 0.5, stoneMat: 'limestone', colorStone: '#93897a', colorStone2: '#776e61', colorJoint: '#7f7666', age: 0.3, care: 0.7 },
  'stepping stones in gravel': { pattern: 'stepping', width: 3.4, depth: 1.4, unit: 0.36, relief: 0.6, stoneMat: 'granite', colorStone: '#66635d', colorStone2: '#59564f', colorJoint: '#8a806f', age: 0.5, care: 0.6 },
};
export const defaults = () => defaultsOf(schema);
export const validate = (params) => validateWith(schema, params);
export const variant = (seed, base = defaults(), amount = 0.5) => validate({ ...variantWith(schema, validate(base), seed, amount), seed: 1 + (hash32('paving-variant', seed) % 999) });
export const preset = (name) => validate({ ...PRESETS[name] });
export default { meta, schema, build, draw, pave, stone, grate, PRESETS, defaults, validate, variant, preset, materials };
