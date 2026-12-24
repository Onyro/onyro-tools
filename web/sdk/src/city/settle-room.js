// settle-room.js: A NEW SETTLEMENT MAKES ROOM FOR WHAT STANDS THERE. The space rule already moves a town's lots out of a heavier thing's footprint; the lots and the hero of a settlement placed EARLIER (settlements were skipped as equals), and the explicit objects the user placed before (a tree, a well, a statue). This turns both into the footprint specs planSettlement's o.space takes, so the SAME engine (relaxRects: the smallest move out, shrink, displace inside the area, hold, count) makes the room. Pure JS. lotHeavies(plan, off, X, o) an earlier settlement's lots and hero as rect specs in the new plan's frame. plan: its planSettlement result (its frame: world = local + off, off { x, z }); X { x, z }: the new plan's origin (world); o { reach (m: only the ones within it of X, default 1e9), margin (m kept between lots, default 1.5), id } objectHeavy(fp, X, o) a placed object's space footprint (space.js footprint(): { kind, spec, weight, margin, id }) as a spec in the new plan's frame (a rect keeps its yaw), margin default 1 overlapCount(A, B) how many of A's rects overlap B's rects (the check: two settlements, 0 when they share no ground); each { x, z, w, d, yaw } in one frame
import { WEIGHTS } from '../recipes/space.js';

const r2 = (v) => +(+v).toFixed(2);
export function lotHeavies(plan, off, X, o = {}) {
  const out = [], reach = o.reach ?? 1e9, margin = o.margin ?? 1.5, ox = (off?.x ?? 0) - X.x, oz = (off?.z ?? 0) - X.z, id = o.id ?? plan?.preset ?? 'town';
  const add = (p, pad, tag) => { const x = p.x + ox, z = p.z + oz; if (Math.hypot(x, z) > reach) return; out.push({ kind: 'rect', x: r2(x), z: r2(z), w: r2(p.w + pad), d: r2(p.d + pad), yaw: +(p.yaw ?? 0).toFixed(3), weight: WEIGHTS.building, margin, id: `${id}:${tag}` }); };
  for (const p of plan?.plots ?? []) add(p, 0, p.id ?? 'lot');
  if (plan?.hero) add(plan.hero, 4, 'hero');
  return out;
}

export function objectHeavy(fp, X, o = {}) {
  if (!fp?.spec) return null; const s = fp.spec, margin = o.margin ?? 1, id = fp.id ?? s.id ?? 'object';
  if (s.kind === 'rect') return { kind: 'rect', x: r2(s.x - X.x), z: r2(s.z - X.z), w: r2(s.w), d: r2(s.d), yaw: s.yaw ?? 0, weight: WEIGHTS.building, margin, id };
  const [bx, bz, br] = fp.box ?? [s.x, s.z, s.r ?? 0.5];
  return { kind: 'circle', x: r2(bx - X.x), z: r2(bz - X.z), r: r2(Math.max(0.2, br) + (o.pad ?? 1)), weight: WEIGHTS.building, margin, id };   /* pad: the relax tests a lot at its 9 sample points (space.js rectPts), so a small object could sit between two; a metre of padding closes the gap */
}

const corners = (r) => { const c = Math.cos(r.yaw ?? 0), s = Math.sin(r.yaw ?? 0), hw = r.w / 2, hd = r.d / 2; return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [r.x + u * c - v * s, r.z + u * s + v * c]); };
/** separating-axis overlap of two rects (touching does not count) */
export function rectsOverlap(a, b) {
  const A = corners(a), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4], nx = q[1] - p[1], nz = p[0] - q[0]; let a0 = 1e18, a1 = -1e18, b0 = 1e18, b1 = -1e18;
    for (const [x, z] of A) { const d = x * nx + z * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const [x, z] of B) { const d = x * nx + z * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 <= b0 + 1e-6 || b1 <= a0 + 1e-6) return false; }
  return true;
}
export function overlapCount(A, B) {
  let n = 0; const cell = 40, g = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  for (const b of B) { const k = key(Math.floor(b.x / cell), Math.floor(b.z / cell)); (g.get(k) ?? g.set(k, []).get(k)).push(b); }
  for (const a of A) { const i = Math.floor(a.x / cell), j = Math.floor(a.z / cell); let hit = false; for (let di = -1; di <= 1 && !hit; di++) for (let dj = -1; dj <= 1 && !hit; dj++) for (const b of g.get(key(i + di, j + dj)) ?? []) if (rectsOverlap(a, b)) { hit = true; break; } if (hit) n++; }
  return n;
}
