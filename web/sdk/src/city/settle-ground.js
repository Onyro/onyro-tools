// settle-ground.js: THE GROUND UNDER A SETTLEMENT. A district layer (district-data.js: ground, shape, relief, facing, terrace, band) becomes the land kit's own stamp: exact Level and bench strokes for sdk/src/recipes/terrain/land-brush.js, put by the stamp path a building's pad takes (web/build-add-land.js stamp), so the land under the town is levelled or reshaped exactly and its edge fades into the land round it, never steeper than 30 degrees. follow the land as it is (no strokes: every settlement before this, and every saved scene) level the ground under the town flattened at the median of its land, faded into the land round it (the default of a new district) own its own ground, by choice: flat, a slope, a hill, a cliff or a gentle shore (auto: the place's own, read off its plan's ground), seated on the land, never under the water THE GROUND IS THE TOWN'S, NOT THE ITEM'S DISC: groundOf takes the circle round the footprints and chooses: ONE GROUND (groundFor) for a town up to GROUND_MAX_R on land a modest edge can meet (bandMax), with no water in it; else FLOORS (localGround): the land followed, a bench under each street and a level floor under each building. One ground's strokes (the plan's frame, its heights; web/build-settle-ground.js moves them to the scene): 1 Level fills over the ground and its edge: the lowest level, then each terrace (terrace: the step height; 0: small steps blended smooth), ascending 2 an ERASE of everything outside the circle, faded over the band: inside the circle the ground is exact, outside it only ever goes back to the land (a bench on the rim reached past the middle of a small town and tore it: a 58.9 m step in Amalfi). soft -0.4 is no edge noise (land-brush.js edgeOf), so the plan and the land agree 3 a bench under each street that leaves the circle The plan is made on the land WITHOUT the town's own stamp (settlement.js, globalThis.__landMute), so planned again after a reload it finds the same ground. NOTHING BUILT WHILE THE USER WAITS (F rules): the plan's ground is no raster: strokeField reads the strokes at a point with the land kit's own maths; the scene's raster is worked out in a worker (terrain/stamp-async.js). Pure JS (no three.js). await groundOf(D, { footprints, streets, baseAt, ownAt, dry, slice }) -> null (follow) | one ground or the floors; both { mode, strokes, heightAt, box, stats, centre, r, relief, base } groundFor(D, { cx, cz, r, baseAt, ownAt, floor }) -> one ground (no streets), or null when its edge would pass bandMax await localGround(D, { footprints, streets, baseAt, cx, cz, r, dry, slice }) -> { mode, local: true, strokes, heightAt, box, stats } (slice: the plan's yield) strokeField(strokes, baseAt) -> { heightAt(x, z), n } shapeOf(D, { cx, cz, r, ownAt }) -> { shape, relief, facing, p(x, z) 0..1 } GROUND_MAX_R
import { benchProfile, benchLevelAt, cumOf } from '../recipes/terrain/land-bench.js';

export const GROUND_MAX_R = 600;
const TAN30 = Math.tan(Math.PI / 6), SM_PEAK = 1.5;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const median = (a) => { const s = a.filter(Number.isFinite).sort((p, q) => p - q), n = s.length; return n ? (n % 2 ? s[(n - 1) >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const RELIEF = { flat: 0, slope: 12, hill: 22, cliff: 36, shore: 5 };
/* the land kit's Level weight (land-brush.js levelW: soft 1 holds the level to 0.3 r, gone at 1.2 r) */
const levelW = (t, soft) => 1 - sm(0.95 - 0.65 * Math.min(1, Math.max(0, Number.isFinite(+soft) ? +soft : 0.5)), 1.2, t);
/** land-brush.js nearestFill: the signed distance to a filled outline plus its inset, 0 deep inside */
function fillD(s, x, z) { let d = Infinity, inside = false;
  for (const P of s.rings ?? [s.pts]) for (let n = P.length, i = 0, j = n - 1; i < n; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), dd = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (dd < d) d = dd; if ((a[1] > z) !== (b[1] > z) && x < a[0] + (z - a[1]) / (b[1] - a[1]) * dx) inside = !inside; }
  if (s.outside) inside = !inside; return Math.max(0, (inside ? -d : d) + (+s.inset || 0)); }
/** the nearest point of a path: { d, s } (arc length) */
function pathNear(P, x, z) { let d = Infinity, s = 0, acc = 0; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9, L = Math.sqrt(L2), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), dd = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (dd < d) { d = dd; s = acc + t * L; } acc += L; } return { d, s }; }
/** THE STROKES READ AT A POINT, no raster: Level fills, benches with their levels given and the outside erase (the only features this file lays), in the land kit's order and maths, read from the last stroke back
 *  (a stroke that holds the land whole ends the read: the land under it is never asked). A hash of cells lists the strokes that reach each cell. */
export function strokeField(strokes, baseAt = () => 0) {
  const S = strokes.map((s, i) => { const bench = s.feature === 'bench', reach = s.erase ? s.r * 2.04 : bench ? +s.r : 1.2 * +s.r; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const P of s.rings ?? [s.pts]) for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
    return { s, i, bench, erase: !!s.erase, fill: !!s.fill && s.pts.length > 2, x0: x0 - reach, z0: z0 - reach, x1: x1 + reach, z1: z1 + reach, L: +s.level || 0, flat: bench ? (+s.flat > 0 ? Math.min(+s.flat, s.r * 0.95) : s.r * 0.4) : 0, cum: bench ? cumOf(s.pts) : null }; });
  let X0 = Infinity, Z0 = Infinity, X1 = -Infinity, Z1 = -Infinity; for (const q of S) { X0 = Math.min(X0, q.x0); Z0 = Math.min(Z0, q.z0); X1 = Math.max(X1, q.x1); Z1 = Math.max(Z1, q.z1); }
  const CELL = Math.max(16, Math.min(64, Math.sqrt(Math.max(1, (X1 - X0) * (Z1 - Z0)) / 4096))), cells = new Map(), key = (i, j) => i * 65536 + j;
  for (const q of S) for (let i = Math.floor((q.x0 - X0) / CELL); i <= Math.floor((q.x1 - X0) / CELL); i++) for (let j = Math.floor((q.z0 - Z0) / CELL); j <= Math.floor((q.z1 - Z0) / CELL); j++) { const k = key(i, j); (cells.get(k) ?? cells.set(k, []).get(k)).push(q); }
  const heightAt = (x, z) => {
    if (!(x >= X0 && x <= X1 && z >= Z0 && z <= Z1)) return baseAt(x, z);
    const list = cells.get(key(Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL))); if (!list) return baseAt(x, z);
    let acc = 0, keep = 1, land = 0;
    for (let k = list.length - 1; k >= 0; k--) { const q = list[k]; if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue; let w = 0, L = q.L;
      if (q.erase) { w = 1 - sm(0.6, 1.2, fillD(q.s, x, z) / q.s.r); land += keep * w; keep *= 1 - w; if (keep <= 1e-9) return acc + land * baseAt(x, z); continue; }
      if (q.bench) { const n = pathNear(q.s.pts, x, z); w = 1 - sm(q.flat, q.s.r, n.d); if (w > 0) L = benchLevelAt(q.cum, q.s.levels, n.s); }
      else w = levelW((q.fill ? fillD(q.s, x, z) : pathNear(q.s.pts, x, z).d) / q.s.r, q.s.soft);
      if (w > 0) { acc += keep * w * L; keep *= 1 - w; if (keep <= 1e-9) return land > 0 ? acc + land * baseAt(x, z) : acc; } }
    return acc + (keep + land) * baseAt(x, z);
  };
  return { heightAt, n: S.length, box: { x0: X0, z0: Z0, x1: X1, z1: Z1 } };
}
/** sample points over a disc (a sunflower), with the rim */
const discPts = (cx, cz, r, n = 97) => { const out = []; for (let i = 0; i < n; i++) { const a = i * 2.39996, q = r * Math.sqrt((i + 0.5) / n); out.push([cx + Math.cos(a) * q, cz + Math.sin(a) * q]); } return out; };

/** the profile of a shape along u (-1 high side .. 1 low side, the way it falls) or the radius (hill): 0..1 */
const PROFILE = {
  slope: (u) => (1 - u) / 2,
  shore: (u) => Math.pow(Math.max(0, (1 - u) / 2), 1.5),
  cliff: (u) => 0.18 * (1 - u) / 2 + 0.82 * (1 - sm(0.12, 0.38, u)),
  hill: (rho) => Math.max(0, 1 - rho * rho),
};

/** the place's own ground read off its plan (ownAt in the plan's frame): a hill (the middle highest) or a slope (a plane fits), its relief and which way it falls; flat when it barely moves */
function readOwn(ownAt, cx, cz, r) {
  const P = discPts(cx, cz, r * 0.9, 61), H = P.map(([x, z]) => ownAt(x, z)); let lo = Infinity, hi = -Infinity; for (const h of H) { if (h < lo) lo = h; if (h > hi) hi = h; } if (!(hi - lo > 2)) return { shape: 'flat', relief: 0, facing: 0 };
  let sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0, sh = 0, sxh = 0, szh = 0; const n = P.length;
  for (let i = 0; i < n; i++) { const x = P[i][0] - cx, z = P[i][1] - cz, h = H[i]; sx += x; sz += z; sxx += x * x; szz += z * z; sxz += x * z; sh += h; sxh += x * h; szh += z * h; }
  const mh = sh / n, cxx = sxx - sx * sx / n, czz = szz - sz * sz / n, cxz = sxz - sx * sz / n, cxh = sxh - sx * sh / n, czh = szh - sz * sh / n, det = cxx * czz - cxz * cxz || 1e-9;
  const gx = (czz * cxh - cxz * czh) / det, gz = (cxx * czh - cxz * cxh) / det;
  let resP = 0, resH = 0, sr = 0, srr = 0, srh = 0; for (let i = 0; i < n; i++) { const x = P[i][0] - cx, z = P[i][1] - cz, q = 1 - (x * x + z * z) / (r * r); sr += q; srr += q * q; srh += q * H[i]; }
  const kH = (srh - sr * sh / n) / Math.max(1e-9, srr - sr * sr / n), cH = mh - kH * sr / n;
  for (let i = 0; i < n; i++) { const x = P[i][0] - cx, z = P[i][1] - cz, q = 1 - (x * x + z * z) / (r * r); resP += (H[i] - (mh + gx * (x - sx / n) + gz * (z - sz / n))) ** 2; resH += (H[i] - (cH + kH * q)) ** 2; }
  if (kH > 0 && resH < resP) return { shape: 'hill', relief: r2(Math.min(120, hi - lo)), facing: 0 };
  const fall = Math.atan2(-gx, -gz), deg = ((fall * 180) / Math.PI + 360) % 360;   /* facing: the way it falls (0: toward +z) */
  return { shape: 'slope', relief: r2(Math.min(120, hi - lo)), facing: Math.round(deg / 5) * 5 % 360 };
}

/** the shape of its own ground: { shape, relief, facing, p(x, z) 0..1 (1 the top) } */
export function shapeOf(D = {}, { cx = 0, cz = 0, r = 100, ownAt = null } = {}) {
  let shape = D.shape ?? 'auto', relief = +D.relief > 0 ? +D.relief : null, facing = Number.isFinite(+D.facing) ? +D.facing : 0;
  if (shape === 'auto') { const o = ownAt ? readOwn(ownAt, cx, cz, r) : { shape: 'flat', relief: 0, facing: 0 }; shape = o.shape; relief ??= o.relief; if (D.facing == null || +D.facing === 0) facing = o.facing; }
  relief = Math.max(0, Math.min(120, (shape === 'cliff' ? 0.6 : 0.35) * r, relief ?? RELIEF[shape] ?? 0));   /* no more than the town's size can carry (a hill at 35 degrees): the arch dam's gorge is deeper than its town is wide */ if (shape === 'flat' || relief < 0.05) return { shape: 'flat', relief: 0, facing, p: () => 0 };
  const th = (facing * Math.PI) / 180, fx = Math.sin(th), fz = Math.cos(th);
  const p = shape === 'hill' ? (x, z) => PROFILE.hill(Math.hypot(x - cx, z - cz) / r) : (x, z) => PROFILE[shape](Math.max(-1, Math.min(1, ((x - cx) * fx + (z - cz) * fz) / r)));
  return { shape, relief, facing, p, dir: [fx, fz] };
}

/** the part of the circle R (past the town's own r: the edge's ground too) at or above q (0..1) of the shape, as a polygon (a circle for a hill, cut by a line for the rest), null when empty */
function above(S, q, cx, cz, r, R, n = 40) {
  if (S.shape === 'hill') { const rr = r * Math.sqrt(Math.max(0, 1 - q)); if (rr < 1) return null; const out = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([r2(cx + Math.cos(a) * rr), r2(cz + Math.sin(a) * rr)]); } return out; }
  const f = PROFILE[S.shape]; let lo = -1, hi = 1; if (f(-1) < q) return null; if (f(1) >= q) hi = 1; else for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (f(m) >= q) lo = m; else hi = m; }
  const uq = f(1) >= q ? Infinity : lo, [fx, fz] = S.dir, ring = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ring.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); }
  const uOf = (p) => ((p[0] - cx) * fx + (p[1] - cz) * fz) / r, out = [];
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], ua = uOf(a), ub = uOf(b); if (ua <= uq) out.push(a); if ((ua <= uq) !== (ub <= uq)) { const t = (uq - ua) / (ub - ua); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
  if (out.length < 3) return null; let A = 0; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; A += a[0] * b[1] - b[0] * a[1]; } if (Math.abs(A) / 2 < 20) return null;
  return out.map((p) => [r2(p[0]), r2(p[1])]);
}

/* the widest edge a ground may take: */
export const bandMax = (r, band = 0) => Math.max(+band || 0, Math.min(60, Math.max(24, r / 3)));
/** the ground of a district: one ground, or floors where one would be too wide, too steep at its edge, or in the water. dry(x, z): is this land above the water (nothing: everywhere) */
export async function groundOf(D = {}, { footprints = [], streets = [], baseAt = () => 0, ownAt = null, dry = null, slice = null } = {}) {
  const mode = D.ground ?? 'follow'; if (mode !== 'level' && mode !== 'own') return null; const P = []; for (const f of footprints) for (const p of f?.polygon ?? []) P.push(p); if (!P.length) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; let r = 0; for (const p of P) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz)); r = Math.ceil(r + 10); if (slice) await slice('ground');
  /* water inside: a flat fill would make land of the sea; the lowest dry land is as low as its own ground may go */
  let wet = 0, floor = Infinity; if (dry) for (const [x, z] of discPts(cx, cz, r + 12, 61)) { if (dry(x, z)) floor = Math.min(floor, baseAt(x, z)); else wet++; }
  let shore = wet > 0; if (dry && !shore) for (let i = 0; i < 48 && !shore; i++) { const t = (i / 24) * Math.PI * 2, q = r + (i < 24 ? 60 : 160); shore = !dry(cx + Math.cos(t) * q, cz + Math.sin(t) * q); }   /* water near: its own ground stays above the lowest dry land here */
  if (slice) await slice('ground water');
  const g = r <= GROUND_MAX_R && !(wet && mode === 'level') ? groundFor(D, { cx, cz, r, baseAt, ownAt, floor: shore && Number.isFinite(floor) ? floor : -Infinity }) : null; if (slice) await slice('ground read');
  if (g) {   /* a bench under each street that leaves the circle */
    const at = g.heightAt, n0 = g.strokes.length; let grade = 0; for (const st0 of streets ?? []) { const line = st0?.line ? carryEnds(st0, cx, cz, r, g.band) : null; if (!line || line.length < 2 || !line.some((p) => Math.hypot(p[0] - cx, p[1] - cz) > r - 4)) continue; const st = { ...st0, line };
      const b = benchOfStreet(st, at, null, (x, z) => Math.hypot(x - cx, z - cz) <= r + 1, !(g.relief > 0)); if (b) { grade = Math.max(grade, b.grade); g.strokes.push(b.stroke); } if (slice) await slice('ground streets'); }
    if (g.strokes.length > n0) { const F = strokeField(g.strokes, baseAt); g.heightAt = F.heightAt; g.box = F.box; } g.stats.grade = r2(grade); g.stats.climb = climbOf(streets, g.heightAt); g.stats.strokes = g.strokes.length; return g; }
  return localGround(D, { footprints, streets, baseAt, cx, cz, r, dry, slice });
}
/** one ground on a circle (cx, cz, r) over the land baseAt (the plan's frame); ownAt: the place's own ground (a district plan's heightAt), for shape auto. null: its edge would need more than bandMax */
export function groundFor(D = {}, { cx = 0, cz = 0, r = 100, baseAt = () => 0, ownAt = null, floor = -Infinity } = {}) {
  const mode = D.ground, S = mode === 'own' ? shapeOf(D, { cx, cz, r, ownAt }) : { shape: 'flat', relief: 0, facing: 0, p: () => 0 }, BM = bandMax(r, D.band), N = 48, NE = 32;
  const T = Math.max(0, +D.terrace || 0), nMax = 18; let step = 0, levels = 0;
  if (S.relief > 0.05) { step = T > 0 ? Math.max(T, S.relief / nMax) : Math.max(0.75, S.relief / nMax); levels = Math.min(nMax, Math.floor(S.relief / step + 1e-6)); }
  const spacing = S.relief > 0 ? (2 * r * step) / S.relief : r, rT0 = T > 0 ? 10 : Math.min(40, Math.max(16, spacing * 1.6)), rF = 16;
  const circle = (q, n = N) => { const o = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; o.push([r2(cx + Math.cos(t) * q), r2(cz + Math.sin(t) * q)]); } return o; };
  /* the fills reach past the edge (band + 4) and their own fade must end inside the erase's box (2.04 x its r = 3.4 bands), or a terrace would leak past it */
  const build = (base, b = BM) => { const R = r + b + 4, rT = Math.min(rT0, 2 * b - 4); const L = [{ feature: 'level', fill: true, pts: circle(R), inset: rF / 4, r: rF, strength: 1, soft: 1, level: r3(base) }];
    for (let k = 1; k <= levels; k++) { const poly = above(S, (k * step) / S.relief, cx, cz, r, R); if (!poly) break; L.push({ feature: 'level', fill: true, pts: poly, inset: r2(rT / 4), r: r2(rT), strength: 1, soft: 1, level: r3(base + k * step) }); } return L; };
  /* seated on the land inside its circle: the median of (land - its own height) half way out to the edge and along it, so a hill rises from the land; never under the water */
  const rel = strokeField(build(0), () => 0).heightAt, seat = []; for (const [q, n] of [[0.92, 32], [0.6, 16]]) for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, x = cx + Math.cos(t) * r * q, z = cz + Math.sin(t) * r * q; seat.push(baseAt(x, z) - rel(x, z)); }
  const base = r3(Math.max(floor, median(seat))), F0 = build(base), top = strokeField(F0, () => base).heightAt;
  /* the edge: wide enough for 30 degrees at its steepest (1.5 x its mean) from the ground there to the land past it, never past bandMax: a level ground that needs more is no ground for this land; its own takes the steeper edge */
  let band = Math.max(12, Math.min(BM, +D.band || 24)), dh = 0;
  for (let it = 0; it < 4; it++) { dh = 0; for (let i = 0; i < NE; i++) { const t = (i / NE) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); for (const q of [0.5, 1]) { const x = cx + c * (r + band * q), z = cz + s * (r + band * q); dh = Math.max(dh, Math.abs(baseAt(x, z) - top(x, z))); } }
    const need = (SM_PEAK * dh) / TAN30; if (need <= band + 0.5) break; if (need > BM && mode === 'level') return null; band = Math.min(BM, Math.ceil(need)); } band = r2(band);
  const re = r3(band / 0.6), strokes = [...build(base, band), { feature: 'level', erase: true, fill: true, outside: true, pts: circle(r), inset: r3(1.2 * re), r: re, strength: 1, soft: -0.4 }], G = strokeField(strokes, baseAt);
  return { mode, shape: S.shape, relief: S.relief, facing: S.facing, step: r3(step), levels, base, band, flat: 0, centre: [r2(cx), r2(cz)], r: r2(r), strokes, heightAt: G.heightAt, box: G.box, stats: { drop: r2(dh), band, steep: (SM_PEAK * dh) / band > TAN30 * 1.05, strokes: strokes.length } };
}
/*
 * A STREET THAT ENDS IN THE EDGE: its end is not benched, the edge itself carries it, so the end cap fades with the
 * edge. The line without its tails outside r that end within the edge (band) and the cap's own reach; a tail that goes on past it is a road over the land and keeps its bench
 */
export function carryEnds(st, cx, cz, r, band) {
  let L = st.line; const cap = Math.max(2, (+st.width || 6) / 2 + 0.5) + 10, D = (p) => Math.hypot(p[0] - cx, p[1] - cz);
  for (let side = 0; side < 2; side++) { L = [...L].reverse(); const n = L.length; if (n < 2 || D(L[n - 1]) <= r || D(L[n - 1]) > r + band + cap) continue;
    let k = n - 1, far = 0; while (k >= 0 && D(L[k]) > r) { far = Math.max(far, D(L[k])); k--; } if (far > r + band + cap) continue; if (k < 0) return [];
    let a = 0, b = 1; const p = L[k], q = L[k + 1]; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (D([p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m]) > r) b = m; else a = m; }
    L = [...L.slice(0, k + 1), [r2(p[0] + (q[0] - p[0]) * a), r2(p[1] + (q[1] - p[1]) * a)]]; }
  return L;
}
/** the steepest a street climbs on the ground it stands on, degrees, over CLIMB_RUN metres of it (a kerb or a joint is no climb) */
const CLIMB_RUN = 24;
export function climbOf(streets, at) {
  let top = 0; for (const st of streets ?? []) { const line = st?.line; if (!(line?.length > 1) || /canal|river|water|stair|step/.test(st.kind ?? '') || +st.width > 40) continue; const cum = cumOf(line), T = cum.at(-1); if (T < CLIMB_RUN) continue; let k = 0; const H = [], n = Math.ceil(T / 8);
    for (let i = 0; i <= n; i++) { const s = (T * i) / n; while (k < line.length - 2 && cum[k + 1] < s) k++; const u = (s - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]); H.push(at(line[k][0] + (line[k + 1][0] - line[k][0]) * u, line[k][1] + (line[k + 1][1] - line[k][1]) * u)); }
    const m = Math.max(1, Math.round((CLIMB_RUN * n) / T)); for (let i = m; i <= n; i++) top = Math.max(top, Math.abs(H[i] - H[i - m]) / ((m * T) / n)); }
  return r2((Math.atan(top) * 180) / Math.PI);
}
/** a street's bench: its profile smoothed on the ground, toward 7 degrees along it but never more than STREET_CUT off the ground; the points in the water are left out; where hold(x, z) says so (the town's own ground) it is the ground itself, and the street
 *  climbs away from there, so no bench tilts a building beside it */
function benchOfStreet(st, at, dry = null, hold = null, wide = false) {
  if (/canal|river|water/.test(st.kind ?? '') || +st.width > 40) return null;   /* a river is no street: the Nile is 161 m wide, level across it a step stood in its bank */
  let line = st.line; if (dry) { let a = 0, b = line.length; while (a < b && !dry(line[a][0], line[a][1])) a++; while (b > a && !dry(line[b - 1][0], line[b - 1][1])) b--; line = line.slice(a, b); } if (line.length < 2) return null;
  const flat = r2(Math.max(2, (+st.width || 6) / 2 + 0.5)), pr = benchProfile(line, at, { step: Math.max(hold ? 6 : 12, cumOf(line).at(-1) / (hold ? 100 : 60)), flat, maxGrade: 7, smoothPasses: 6 }); if (pr.pts.length < 2) return null;
  if (hold) { const P = pr.pts, L = pr.levels, H = P.map((p) => hold(p[0], p[1])), k = Math.tan((7 * Math.PI) / 180), go = (i, j) => { if (H[i]) return; const d = k * Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); L[i] = Math.max(L[j] - d, Math.min(L[j] + d, L[i])); }; for (let i = 0; i < P.length; i++) if (H[i]) L[i] = at(P[i][0], P[i][1]); if (H.some(Boolean)) { for (let i = 1; i < P.length; i++) go(i, i - 1); for (let i = P.length - 2; i >= 0; i--) go(i, i + 1); } }
  /* never a trench or a wall: at most STREET_CUT off the ground it runs on, whatever that makes its grade (a street up a 22 % hill held to 7 degrees cut 16 m deep between its houses) */
  let grade = 0; const L = pr.levels.map((v, i) => { if (hold?.(pr.pts[i][0], pr.pts[i][1])) return v; const g = at(pr.pts[i][0], pr.pts[i][1]); return Math.max(g - STREET_CUT, Math.min(g + STREET_CUT, v)); }); for (let i = 1; i < L.length; i++) grade = Math.max(grade, (Math.atan(Math.abs(L[i] - L[i - 1]) / Math.max(0.1, Math.hypot(pr.pts[i][0] - pr.pts[i - 1][0], pr.pts[i][1] - pr.pts[i - 1][1]))) * 180) / Math.PI);
  /* its sides fade over 10 m; a wide street that runs on past a flat ground's edge fades over as much as the drop beside it needs for about 30 degrees, 30 m at most (Dubai: 44 degrees over 10 m) */
  let side = 10; if (wide) { let dh = 0; for (let i = 0; i < L.length; i++) { const p = pr.pts[i], a = pr.pts[Math.max(0, i - 1)], b = pr.pts[Math.min(L.length - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (hold?.(p[0], p[1])) continue; for (const k of [-1, 1]) for (const o of [flat + 5, flat + 15]) { const x = p[0] - (k * o * (b[1] - a[1])) / n, z = p[1] + (k * o * (b[0] - a[0])) / n; dh = Math.max(dh, Math.abs(at(x, z) - L[i])); } } side = Math.min(30, Math.max(10, (SM_PEAK * dh) / TAN30)); }
  return { grade, stroke: { feature: 'bench', pts: pr.pts, levels: L.map(r3), flat, r: r2(flat + side), strength: 1, soft: 0 } };
}

/* LOCAL GROUND (a town wider than GROUND_MAX_R): a floor's reach, the widest footprint levelled, what follows the land, the gap that counts as touching, the most a shared terrace moves a floor */
const PAD_R = 10, PAD_MIN = 4.5,   /* a floor's fade is never narrower than two cells of the land's grid (land-limits.js), so the land drawn is the ground planned */
  PAD_MAX = 420, NO_PAD = /wall|gate|bridge|pier|quay|jetty|dock|harbour|canal|aqueduct|ramp|stair/, TOUCH = 1.5, SHARE = 1.25;
/** the most a street's bench leaves the ground it runs on, metres */
const STREET_CUT = 1.2;
/** the least distance between two outlines (0 when they cross or one holds the other), given up as Infinity past `max` by their boxes */
function gapOf(a, b, max) {
  if (a.x0 - b.x1 > max || b.x0 - a.x1 > max || a.z0 - b.z1 > max || b.z0 - a.z1 > max) return Infinity; let d = Infinity;
  for (const [p, q] of [[a, b], [b, a]]) for (const v of p.pts) { d = Math.min(d, fillD({ pts: q.pts }, v[0], v[1])); if (d <= 0) return 0; } return d;
}
/** does one outline reach more than half a metre into the other (a tower on its podium, a court in its block): they can only stand on one floor */
const crosses = (a, b) => [[a, b], [b, a]].some(([p, q]) => [...p.pts, [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2]].some((v) => fillD({ pts: q.pts, inset: 0.5 }, v[0], v[1]) <= 0));
/*
 * the ground of a town too wide to level whole: it follows the land and is levelled where the town stands. Every building has a floor, the median of the land under it (on the terrace step when
 * D.terrace is set); touching buildings whose floors are within SHARE of a common level share one terrace. In order:
 * 1 a wide shoulder per building, as wide as its cut or fill needs to fade out at about 30 degrees, highest first
 * 2 a bench under each street along the ground the shoulders left (smoothed, level across, never more than STREET_CUT off it)
 * 3 each building's floor, exact, its reach kept inside the gap to the next building on another level, highest first: where two still meet the lower is laid last, so land never stands over a floor
 * (the upper building's own stone base goes down to it: a terrace wall)
 * Walls, gates, bridges and quays follow the land as they are. its raster is worked out in the land worker (scene-fill.js), the old land standing until it is in
 */
/*
 * BUILDINGS THAT STEP DOWN A HILL: a plain building (a house, a block of flats, a hall of offices, a shed) whose land falls more than
 * STEP_AT under it is built as a row of parts, each on its own floor about a storey from the next, along its own walls; a part is never narrower than PART_MIN. A landmark, a tower or a tall block is one thing and stays whole: it is dug
 * into the hill no more than DIG and stands on a base below that. -> { footprints, stepped, whole: [those whose land falls more than 2 x DIG] }
 */
const STEP_AT = 5, PART_FALL = 3.6, PART_MIN = 9, DIG = 6, STEPS = /^(house|terrace|shop|apartment|civic|warehouse|barn|tithebarn)$/, TALL = (f) => (+f.levels || 0) * (+f.levelsScale || 1) > 8 || +f.height > 28;   /* a tall block is a tower: cut in strips it would be a row of pencils */
export async function stepFootprints(footprints, baseAt, slice = null) {
  const out = []; let stepped = 0, nf = 0; const whole = [];
  for (const f of footprints) { if (slice && (++nf & 15) === 0) await slice('ground steps'); const P = f?.polygon; if (!P || P.length !== 4 || f.hero || NO_PAD.test(f.type ?? '')) { out.push(f); continue; }
    const H = P.map((p) => baseAt(p[0], p[1])); let lo = Infinity, hi = -Infinity; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (!(hi - lo > STEP_AT)) { out.push(f); continue; } if ((f.type && !STEPS.test(f.type)) || TALL(f)) { if (hi - lo > 2 * DIG) whole.push(f.type); out.push(f); continue; }
    /* along each pair of walls: its length and how far the land falls that way */
    const len = (a, b) => Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]), Lu = (len(0, 1) + len(3, 2)) / 2, Lv = (len(1, 2) + len(0, 3)) / 2, fu = Math.max(Math.abs(H[1] - H[0]), Math.abs(H[2] - H[3])), fv = Math.max(Math.abs(H[2] - H[1]), Math.abs(H[3] - H[0]));
    const n = (L, fall) => Math.max(1, Math.min(Math.floor(L / PART_MIN), Math.ceil(fall / PART_FALL))), nu = n(Lu, fu), nv = n(Lv, fv); if (nu * nv < 2) { out.push(f); continue; }
    const at = (u, v) => [0, 1].map((k) => r2((P[0][k] * (1 - u) + P[1][k] * u) * (1 - v) + (P[3][k] * (1 - u) + P[2][k] * u) * v)); stepped++;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) out.push({ ...f, polygon: [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)], part: [i, j], inner: [j > 0, i < nu - 1, j < nv - 1, i > 0].map((v, k) => (v ? k : -1)).filter((k) => k >= 0) }); }   /* inner: the walls it shares with its own building's other parts */
  return { footprints: out, stepped, whole };
}
export async function localGround(D = {}, { footprints: whole0 = [], streets = [], baseAt = () => 0, cx = 0, cz = 0, r = 1000, dry = null, slice = null } = {}) {
  const mode = D.ground ?? 'level', T = Math.max(0, +D.terrace || 0), t0 = (globalThis.performance ?? Date).now(), rest = async (w) => { if (slice) await slice(w); };
  const SF = await stepFootprints(whole0 ?? [], baseAt, slice), footprints = SF.footprints, pads = [], benches = []; await rest('ground steps'); let grade = 0, followed = 0;
  for (const f of footprints ?? []) { await rest('ground pads'); const P = f?.polygon; if (!P || P.length < 3) { followed++; continue; }
    const q = { pts: P.map((p) => [r2(p[0]), r2(p[1])]), x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }; let sx = 0, sz = 0;
    for (const p of q.pts) { q.x0 = Math.min(q.x0, p[0]); q.x1 = Math.max(q.x1, p[0]); q.z0 = Math.min(q.z0, p[1]); q.z1 = Math.max(q.z1, p[1]); sx += p[0]; sz += p[1]; }
    if (NO_PAD.test(f.type ?? '') || Math.max(q.x1 - q.x0, q.z1 - q.z0) > PAD_MAX) { followed++; continue; }
    const mx = sx / P.length, mz = sz / P.length; if (dry && q.pts.some((p) => !dry(p[0], p[1]))) { followed++; continue; }   /* a building in the water (a quay, a boathouse) keeps its water */
    q.rim = q.pts.map((p) => baseAt(p[0], p[1])); q.level = median([baseAt(mx, mz), ...q.rim, ...q.pts.map((p) => baseAt((p[0] + mx) / 2, (p[1] + mz) / 2))]);
    { let hi = -Infinity; for (const h of q.rim) hi = Math.max(hi, h); q.dig = hi - DIG; q.level = Math.max(q.level, q.dig); }   /* never dug deeper than DIG: past that it stands on its base */
    q.area = Math.max(1, (q.x1 - q.x0) * (q.z1 - q.z0)); pads.push(q); }
  /* the neighbours within a floor's reach, by a hash of cells */
  const C = 60, cells = new Map(), near = []; pads.forEach((q, i) => { q.i = i; q.g = q; for (let a = Math.floor((q.x0 - 12) / C); a <= Math.floor((q.x1 + 12) / C); a++) for (let b = Math.floor((q.z0 - 12) / C); b <= Math.floor((q.z1 + 12) / C); b++) { const k = a * 65536 + b; (cells.get(k) ?? cells.set(k, []).get(k)).push(q); } });
  const seen = new Set(); for (const L of cells.values()) for (let a = 0; a < L.length; a++) { await rest('ground neighbours'); for (let b = a + 1; b < L.length; b++) { const u = L[a].i < L[b].i ? L[a] : L[b], v = u === L[a] ? L[b] : L[a], k = u.i * 65536 + v.i; if (seen.has(k)) continue; seen.add(k); const d = gapOf(u, v, 12); if (d < 12) near.push([u, v, d]); } }
  /* terraces: touching buildings share a level while none is moved more than SHARE; two that overlap always share one */
  const G = new Map(pads.map((q) => [q, { m: [q], lo: q.level, hi: q.level }]));
  const join = (a, b) => { a.m.push(...b.m); a.lo = Math.min(a.lo, b.lo); a.hi = Math.max(a.hi, b.hi); for (const q of b.m) G.set(q, a); }; let overlaps = 0;
  for (const [u, v, d] of near) if (d <= 0) { await rest('ground overlaps'); const a = G.get(u), b = G.get(v); if (crosses(u, v)) { overlaps++; if (a !== b) join(a, b); } }
  for (const [u, v] of near.filter((n) => n[2] <= TOUCH).sort((a, b) => Math.abs(a[0].level - a[1].level) - Math.abs(b[0].level - b[1].level))) { const a = G.get(u), b = G.get(v); if (a === b) continue; if (Math.max(a.hi, b.hi) - Math.min(a.lo, b.lo) <= 2 * SHARE) join(a, b); }
  const mid = median(pads.map((q) => q.level)); for (const g of new Set(G.values())) { let L = (g.lo + g.hi) / 2; if (T > 0) L = mid + Math.round((L - mid) / T) * T; for (const q of g.m) L = Math.max(L, q.dig); for (const q of g.m) q.level = r3(L); }
  for (const q of pads) { q.gap = Infinity; q.dh = 0; for (const h of q.rim) q.dh = Math.max(q.dh, Math.abs(h - q.level)); } for (const [u, v, d] of near) if (Math.abs(u.level - v.level) > 0.02) { u.gap = Math.min(u.gap, d); v.gap = Math.min(v.gap, d); }
  pads.sort((a, b) => b.level - a.level || a.i - b.i);
  const pad = (q, R) => ({ feature: 'level', fill: true, pts: q.pts, inset: 0, r: r2(R), strength: 1, soft: 1, level: q.level });
  const wide = pads.filter((q) => q.dh > 0.05).map((q) => pad(q, Math.min(70, Math.max(PAD_R, 4.2 * q.dh)))), W = strokeField(wide, baseAt);
  for (const st of streets ?? []) { await rest('ground streets'); if (!(st?.line?.length > 1)) continue; const b = benchOfStreet(st, W.heightAt, dry); if (b) { grade = Math.max(grade, b.grade); benches.push(b.stroke); } }
  const strokes = [...wide, ...benches, ...pads.map((q) => pad(q, Math.min(PAD_R, Math.max(PAD_MIN, q.gap / 1.2))))], F = strokeField(strokes, baseAt);
  let lo = Infinity, hi = -Infinity, cut = 0, dug = 0; for (const q of pads) { for (const h of q.rim) dug = Math.max(dug, h - q.level); lo = Math.min(lo, q.level); hi = Math.max(hi, q.level); cut = Math.max(cut, q.dh); }
  return { mode, local: true, footprints, shape: 'follow', relief: pads.length ? r2(hi - lo) : 0, facing: 0, step: T, levels: 0, base: pads.length ? r3(lo) : 0, band: 70, flat: 0, centre: [r2(cx), r2(cz)], r: r2(r),
    strokes, heightAt: F.heightAt, box: F.box, stats: { local: true, streets: benches.length, pads: pads.length, terraces: new Set(G.values()).size, overlaps, followed, cut: r2(cut), dug: r2(dug), stepped: SF.stepped, gentler: SF.whole.length, grade: r2(grade), climb: climbOf(streets, F.heightAt), ms: Math.round((globalThis.performance ?? Date).now() - t0) } };
}
