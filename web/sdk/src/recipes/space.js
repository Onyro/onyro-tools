// space.js: THE SPACE RULE, EVERYTHING MAKES ROOM. Pure JS (Node, a worker, the page). Every placed thing has a FOOTPRINT and a WEIGHT (hero > buildings > water > settlements > objects > carpets > ground cover). Heavier things make room: lighter POINTS (settlement plots, carpet trees, scatter members) relax aside by the smallest move that clears the heavier footprints plus a margin, keep their spacing from each other, and stay inside their own area; a point that cannot fit is reported as displaced, never dropped silently. Points always relax from their HOME (the plan without the heavy thing), so taking the heavy thing away refills the space by itself; keeping it as a clearing or plaza is a record of its own (a footprint with the removed thing's weight). WEIGHTS, weightOf(kind | rec, override) the ladder; 'circle', x, z, r } | { kind: 'rect', x, z, w, d, yaw } | { kind: 'poly', pts: its world box when it is built (THREE.Box3-like { min, max }), else its r and scale makeRoom(points, heavies, o) points [{ x, z, r?, w? }] (w: weight, default carpet), heavies [footprint | spec]; o { margin, gap, clash (false: the caller's ok keeps the points apart), ok(i, x, z) -> bool, commit(i, x, z) (a move was kept), rings, step } -> { x: Float64Array, z, moved, meanMove, maxMove, displaced: [i], inside, ms } (inside: points still inside a heavier footprint, 0 when solved) bestSpot(cands, cost) the lowest-cost candidate [{ x, z,... }] (cost(c) -> number; ties keep the first): the hero's spot, any landmark shareAt(own, others, x, z) a carpet's share of the ground where carpet discs overlap (depth into each, crossfaded across the edge; 1 outside any overlap): overlapping carpets blend member shares, and two of the same type read as one wood (their densities sum to one carpet's, no seam, no double count) overWater(fp, wetAt, n) the share of a footprint over water (wetAt(x, z) -> bool), sampled on its box; >= WATER_ASK asks: island, stilts or refuse SPACE_KNOBS margin (m round a heavier footprint) and weight (override), in the component schema form
export const WEIGHTS = { hero: 6, building: 5, water: 4, settlement: 3, object: 2.5, carpet: 2, ground: 1 };
export const WATER_ASK = 0.25;
export const WATER_CHOICES = [
  { id: 'island', label: 'Island', plain: 'Raise ground under it, with a shore' },
  { id: 'stilts', label: 'Stilts', plain: 'Stand it over the water on stilts or a pier' },
  { id: 'refuse', label: 'Don’t place', plain: 'Leave the water as it is' },
];
export const SPACE_KNOBS = {
  spaceMargin: { type: 'number', default: 3, min: 0, max: 30, desc: 'the room kept round a heavier thing: lighter things stand at least this far from its footprint (m)', plain: 'room round it', group: 'place', tier: 'more' },
  weight: { type: 'string', default: 'auto', enum: ['auto', ...Object.keys(WEIGHTS)], desc: 'how heavy it is when things make room: heavier things push lighter ones aside (auto: by its kind)', plain: 'weight', group: 'place', tier: 'more' },
};
const HERO_TYPES = /temple|shrine|pagoda|church|cathedral|castle|mosque|campanile|townhall|skyscraper|windmill|tower|landmark/;

export function kindOfRec(r) {
  if (!r) return 'object'; const f = r.family ?? r.kind;
  if (r.params?.weight && WEIGHTS[r.params.weight] != null) return r.params.weight;
  if (r.feature === 'lake' || r.feature === 'river' || r.feature === 'stream' || f === 'lake' || f === 'water') return 'water';
  if (f === 'settlement') return 'settlement';
  if (f === 'forest' || f === 'carpet') return 'carpet';
  if (r.drift || f === 'life' || f === 'organic' || f === 'ground') return 'ground';
  if (f === 'buildings') return r.params?.hero || HERO_TYPES.test(String(r.preset ?? '') + ' ' + String(r.params?.type ?? '')) ? 'hero' : 'building';
  return 'object';
}
export const weightOf = (k, override) => { if (override != null && override !== 'auto') return WEIGHTS[override] ?? +override; if (typeof k === 'number') return k; return WEIGHTS[typeof k === 'string' ? k : kindOfRec(k)] ?? WEIGHTS.object; };

const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** a footprint: signed distance (negative inside), its bounding circle, weight and margin */
export function footprint(s) {
  if (s?.sd) return s;
  const weight = s.weight != null ? weightOf(s.weight) : WEIGHTS.building, margin = Math.max(0, s.margin ?? SPACE_KNOBS.spaceMargin.default), id = s.id ?? null;
  if (s.kind === 'rect') { const c = Math.cos(s.yaw ?? 0), sn = Math.sin(s.yaw ?? 0), hw = s.w / 2, hd = s.d / 2;
    return { kind: 'rect', id, weight, margin, spec: s, box: [s.x, s.z, Math.hypot(hw, hd)], sd: (x, z) => { const u = (x - s.x) * c + (z - s.z) * sn, v = -(x - s.x) * sn + (z - s.z) * c, qx = Math.abs(u) - hw, qz = Math.abs(v) - hd; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0); } }; }
  if (s.kind === 'poly') { const P = s.pts ?? []; const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
    return { kind: 'poly', id, weight, margin, spec: s, box: [cx, cz, Math.max(...P.map((p) => Math.hypot(p[0] - cx, p[1] - cz)))], sd: (x, z) => { let d = Infinity, inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; d = Math.min(d, segD(x, z, xj, zj, xi, zi)); if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) inside = !inside; } return inside ? -d : d; } }; }
  const r = Math.max(0.05, +s.r || 0.5); return { kind: 'circle', id, weight, margin, spec: { ...s, kind: 'circle' }, box: [s.x, s.z, r], sd: (x, z) => Math.hypot(x - s.x, z - s.z) - r };
}
/* its built box (world, axis aligned) when given, else its r times its scale */
export function footprintOfRec(rec, box, o = {}) {
  const weight = weightOf(rec, rec?.params?.weight), margin = rec?.params?.spaceMargin ?? o.margin;
  /* a plant stands on its trunk: crowns interleave, so its footprint is its own r (a tree dropped in a wood clears its trunk, not its crown) */
  if (rec?.family === 'botany' || rec?.family === 'components') box = null;
  if (box && box.min && box.max && Number.isFinite(box.min.x)) { const w = box.max.x - box.min.x, d = box.max.z - box.min.z; return footprint({ kind: 'rect', x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, w, d, yaw: 0, weight, margin, id: rec?.id }); }
  return footprint({ kind: 'circle', x: +rec.x, z: +rec.z, r: Math.max(0.2, (rec.r ?? 0.5) * (rec.s ?? 1)), weight, margin, id: rec?.id });
}

/** a spatial hash of footprints by their bounding circles (cell: the median size, so a few big ones never flood it) */
function fpHash(F, pad) {
  const rs = F.map((f) => f.box[2]).sort((a, b) => a - b), cell = Math.max(4, (rs[rs.length >> 1] ?? 8) * 2 + pad), H = new Map(), k = (i, j) => i * 73856093 ^ j * 19349663;
  F.forEach((f, n) => { const [x, z, r] = f.box, e = r + f.margin + pad; for (let i = Math.floor((x - e) / cell); i <= Math.floor((x + e) / cell); i++) for (let j = Math.floor((z - e) / cell); j <= Math.floor((z + e) / cell); j++) { const kk = k(i, j); (H.get(kk) ?? H.set(kk, []).get(kk)).push(n); } });
  return (x, z) => H.get(k(Math.floor(x / cell), Math.floor(z / cell))) ?? [];
}
/** a point hash that moves with the points (circle overlaps between lighter points) */
function ptHash(X, Z, R, n, fill = true) {
  let mx = 0.5; for (let i = 0; i < n; i++) mx = Math.max(mx, R[i]); const cell = mx * 2, H = new Map(), k = (i, j) => i * 73856093 ^ j * 19349663, at = new Array(n);
  const add = (i) => { const kk = k(Math.floor(X[i] / cell), Math.floor(Z[i] / cell)); at[i] = kk; (H.get(kk) ?? H.set(kk, []).get(kk)).push(i); };
  const del = (i) => { const L = H.get(at[i]); if (!L) return; const q = L.indexOf(i); if (q >= 0) L.splice(q, 1); };
  if (fill) for (let i = 0; i < n; i++) add(i);
  const clash = (i, x, z, gap) => { const r = R[i] + mx + gap, i0 = Math.floor((x - r) / cell), i1 = Math.floor((x + r) / cell), j0 = Math.floor((z - r) / cell), j1 = Math.floor((z + r) / cell);
    for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) for (const j of H.get(k(a, b)) ?? []) { if (j === i) continue; const rr = R[i] + R[j] + gap; if ((X[j] - x) ** 2 + (Z[j] - z) ** 2 < rr * rr) return true; } return false; };
  return { add, del, clash };
}

/** THE RELAX SOLVE: every point lighter than a footprint it stands in (plus the margin and its own radius) moves by the smallest distance that clears every heavier footprint, keeps its gap from
 *  the other points and passes o.ok; points are taken in order (deterministic), each one's new place counts for the next. Cannot fit within o.rings x o.step of the push: displaced (it stays home). */
/*
 * ONE CARPET'S RELAX THAT SEES ITS NEIGHBOURS. trees: its own (stable ids); nearOf(pred) -> the other carpets' trees where pred(x, z)
 * holds; heavies: the footprints heavier than a carpet; relax(all) -> the kept trees (moved in place). Its trees near a heavy item (inside a footprint's box and pad m: where a tree can move to or be in the
 * way) are relaxed with every other carpet's trees there, in stable id order, so two carpets on one border solve the same points the same way and keep their gaps; only its own come back. Far from every
 * heavy item a tree cannot move: left as it is. Test:
 */
export async function relaxWithNeighbours(trees, nearOf, heavies, relax, pad = 16) {
  if (!trees?.length || !heavies?.length) return trees;
  const B = heavies.map((f) => footprint(f).box), inB = (x, z) => { for (const [cx, cz, r] of B) if (Math.hypot(x - cx, z - cz) <= r + pad) return true; return false; };
  const mine = [], rest = []; for (const t of trees) (inB(t.x, t.z) ? mine : rest).push(t); if (!mine.length) return trees;
  const all = [...mine, ...(nearOf ? nearOf(inB) : [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)), own = new Set(mine);
  for (const t of await relax(all)) if (own.has(t)) rest.push(t); return rest;
}
export function makeRoom(points, heavies, o = {}) { const it = makeRoomSteps(points, heavies, o); let r; do r = it.next(); while (!r.done); return r.value; }
/*
 * the same solve in steps, a yield every 256 points; await makeRoomAsync(points, heavies, o, breathe)
 * gives the page its frames between them (breathe: an async function, speed/scheduler.js loadSched.breathe). The very same answer: the points are taken in the same order
 */
export async function makeRoomAsync(points, heavies, o = {}, breathe = null) { const it = makeRoomSteps(points, heavies, o); let r; for (;;) { r = it.next(); if (r.done) return r.value; if (breathe) await breathe(); } }
export function* makeRoomSteps(points, heavies, o = {}) {
  const t0 = (globalThis.performance ?? Date).now(), n = points.length, F = (heavies ?? []).map(footprint), gap = o.gap ?? 0.2, wDef = o.weight ?? WEIGHTS.carpet;
  const X = new Float64Array(n), Z = new Float64Array(n), R = new Float64Array(n), W = new Float64Array(n);
  for (let i = 0; i < n; i++) { if ((i & 65535) === 65535) yield i; const p = points[i]; X[i] = p.x; Z[i] = p.z; R[i] = Math.max(0, p.r ?? 0); W[i] = p.w ?? wDef; }   /* the valley relaxed 2.4 M trees; the setup yields too */
  const out = { x: X, z: Z, moved: 0, meanMove: 0, maxMove: 0, displaced: [], inside: 0, ms: 0, heavies: F.length };
  if (!F.length || !n) { out.ms = +(((globalThis.performance ?? Date).now() - t0)).toFixed(2); return out; }
  const pad = Math.max(...F.map((f) => f.margin)) + 2, near = fpHash(F, pad), margin = o.margin;
  /* how far a point at (x, z) with radius r sits inside the heavier footprints (0 when clear), and the footprint it is deepest in */
  const depth = (i, x, z) => { let worst = 0, f0 = -1; for (const q of near(x, z)) { const f = F[q]; if (f.weight <= W[i]) continue; const d = (margin ?? f.margin) + R[i] - f.sd(x, z); if (d > worst) { worst = d; f0 = q; } } return [worst, f0]; };
  const P = ptHash(X, Z, R, n, false); for (let i = 0; i < n; i++) { if ((i & 65535) === 65535) yield i; P.add(i); } const ok = o.ok ?? null, rings = o.rings ?? 6, DIRS = o.dirs ?? 16;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if ((i & 255) === 255) yield i;
    const [d0, f0] = depth(i, X[i], Z[i]); if (d0 <= 0) continue;
    const hx = X[i], hz = Z[i], f = F[f0], e = 0.05;
    /* the push: along the footprint's distance gradient, by the depth (a few steps settle polygons and corners) */
    let gx = f.sd(hx + e, hz) - f.sd(hx - e, hz), gz = f.sd(hx, hz + e) - f.sd(hx, hz - e), gl = Math.hypot(gx, gz); if (gl < 1e-9) { gx = Math.cos(i * 2.399); gz = Math.sin(i * 2.399); gl = 1; }
    let px = hx + (gx / gl) * (d0 + 0.01), pz = hz + (gz / gl) * (d0 + 0.01);
    for (let k = 0; k < 4; k++) { const [dd, ff] = depth(i, px, pz); if (dd <= 0) break; const g = F[ff], ax = g.sd(px + e, pz) - g.sd(px - e, pz), az = g.sd(px, pz + e) - g.sd(px, pz - e), al = Math.hypot(ax, az) || 1; px += (ax / al) * (dd + 0.01); pz += (az / al) * (dd + 0.01); }
    /* the smallest move that is clear, keeps its gap and passes ok: the push first, then rings round home just past the push distance */
    P.del(i); const fits = (x, z) => depth(i, x, z)[0] <= 0 && (o.clash === false || !P.clash(i, x, z, gap)) && (!ok || ok(i, x, z));
    let best = null; if (fits(px, pz)) best = [px, pz];
    const base = Math.hypot(px - hx, pz - hz), step = o.step ?? Math.max(0.5, R[i] * 0.8);
    for (let k = 0; !best && k <= rings; k++) { let bd = Infinity; const rr = base + k * step; for (let a = 0; a < DIRS; a++) { const t = (a / DIRS) * Math.PI * 2 + i * 0.37, x = hx + Math.cos(t) * rr, z = hz + Math.sin(t) * rr; if (fits(x, z)) { const dd = Math.hypot(x - px, z - pz); if (dd < bd) { bd = dd; best = [x, z]; } } } }
    if (!best) { out.displaced.push(i); P.add(i); continue; }
    X[i] = best[0]; Z[i] = best[1]; P.add(i); o.commit?.(i, X[i], Z[i]); const mv = Math.hypot(X[i] - hx, Z[i] - hz); out.moved++; sum += mv; out.maxMove = Math.max(out.maxMove, mv);
  }
  const disp = new Set(out.displaced); for (let i = 0; i < n; i++) { if ((i & 1023) === 1023) yield i; if (!disp.has(i) && depth(i, X[i], Z[i])[0] > 1e-6) out.inside++; }
  out.meanMove = out.moved ? +(sum / out.moved).toFixed(2) : 0; out.maxMove = +out.maxMove.toFixed(2); out.ms = +(((globalThis.performance ?? Date).now() - t0)).toFixed(2);
  return out;
}

/** the lowest-cost candidate (the hero's spot): cost(c) -> number, the first of equals wins */
export function bestSpot(cands, cost) { let best = null, bc = Infinity; for (const c of cands) { const v = cost(c); if (v < bc) { bc = v; best = c; } } return best ? { ...best, cost: +bc.toFixed(3) } : null; }

/* Math.hypot of two, step for step as V8 works it out (scaled by the larger, the squares summed with Kahan's correction), so the same number, with no garbage (the builtin boxed its arguments a dart) */
export function hypot2(a, b) { a = Math.abs(a); b = Math.abs(b); const m = a > b ? a : b; if (!(m > 0)) return m === 0 ? 0 : Math.hypot(a, b); if (m === Infinity) return Infinity; const p = a / m, q = b / m, s = p * p, u = q * q, t = s + u; return Math.sqrt(t) * m; }
/** a carpet disc's share where carpet discs overlap: own { cx, cz, r }, others [{ cx, cz, r }]; depth into each disc, crossfaded (1 where no other reaches) */
export function shareAt(own, others, x, z) {
  if (!others?.length) return 1; const dOwn = own.r - hypot2(x - own.cx, z - own.cz); if (dOwn <= 0) return 0; let sum = dOwn;
  for (const q of others) { const d = q.r - hypot2(x - q.cx, z - q.cz); if (d > 0) sum += d; }
  return dOwn / sum;
}
/** the carpet discs another disc overlaps (for shareAt), in the order given */
export const overlapsOf = (own, list) => (list ?? []).filter((q) => q !== own && Math.hypot(q.cx - own.cx, q.cz - own.cz) < q.r + own.r - 0.01).map((q) => ({ cx: q.cx, cz: q.cz, r: q.r }));

/** the share of a footprint over water: wetAt(x, z) -> bool, n x n samples over its bounding square that fall inside the footprint */
export function overWater(fp, wetAt, n = 7) {
  const f = footprint(fp), [cx, cz, r] = f.box; let inside = 0, wet = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = cx - r + (2 * r * (i + 0.5)) / n, z = cz - r + (2 * r * (j + 0.5)) / n; if (f.sd(x, z) > 0) continue; inside++; if (wetAt(x, z)) wet++; }
  return inside ? wet / inside : (wetAt(cx, cz) ? 1 : 0);
}

/** a rect's test points (centre, corners, edge mids) in the world */
export function rectPts(r, grow = 0) { const c = Math.cos(r.yaw ?? 0), s = Math.sin(r.yaw ?? 0), hw = r.w / 2 + grow, hd = r.d / 2 + grow, P = [];
  for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) P.push([r.x + u * hw * c - v * hd * s, r.z + u * hw * s + v * hd * c]); return P; }
/** two yawed rects closer than gap (separating axes; gap may be 0) */
export function rectsHit(a, b, gap = 0) {
  const reach = (a.w + a.d + b.w + b.d) / 1.4 + gap; if (Math.abs(a.x - b.x) > reach || Math.abs(a.z - b.z) > reach) return false;
  for (const ang of [a.yaw ?? 0, (a.yaw ?? 0) + Math.PI / 2, b.yaw ?? 0, (b.yaw ?? 0) + Math.PI / 2]) {
    const ux = Math.cos(ang), uz = Math.sin(ang), pr = (r) => { const c = Math.cos(r.yaw ?? 0), s = Math.sin(r.yaw ?? 0), ex = Math.abs((r.w / 2) * (c * ux + s * uz)) + Math.abs((r.d / 2) * (-s * ux + c * uz)), p = r.x * ux + r.z * uz; return [p - ex, p + ex]; };
    const [a0, a1] = pr(a), [b0, b1] = pr(b); if (a1 + gap <= b0 || b1 + gap <= a0) return false;
  }
  return true;
}
export const RELAX_KNOBS = {
  relaxReach: { type: 'number', default: 1.5, min: 0.5, max: 4, desc: 'how far a house may move to make room, as a share of the heavier thing\'s radius (the local relax)', plain: 'how far houses move', group: 'place', tier: 'more' },
  relaxGap: { type: 'number', default: 0.4, min: 0, max: 4, desc: 'the tightest gap houses may close to when making room (m)', plain: 'tightest gap', group: 'place', tier: 'more' },
  relaxTurn: { type: 'number', default: 0.35, min: 0, max: 1.2, desc: 'how far a house may turn to fit (radians)', plain: 'turn to fit', group: 'place', tier: 'more' },
};
/*
 * THE LOCAL RELAX for dense rect plots. rects [{ x, z, w, d, yaw, wMin?, dMin? }] (wMin, dMin: the low end of its style's size range), heavies
 * [footprint | spec], o { weight (the rects' weight), reach (x the heavy's radius: the furthest move), gap (the tightest gap), turn (radians), nudge (x reach: how far a neighbour shifts), ok(i, r) -> bool
 * (the caller's rule: streets, squares), within(x, z) -> bool (the village boundary), extent (m: how far the last resort looks) }. For each rect in a heavier footprint, in order (nearest the middle first):
 * 1 it moves (and turns a little) to the nearest clear spot within reach, the gap tightened to o.gap; 2 the neighbours in the way shift and turn a little to open a spot; 3 it shrinks to its style's
 * low end and tries 1 and 2 again; 4 it is DISPLACED: the nearest clear spot anywhere inside the boundary, or held (rects[i] null) when none is; counted, never moved out, never dropped silently.
 * -> { rects (x, z, w, d, yaw; null: held), moved, meanMove, maxMove (the ones that stayed local), shifted, turned, shrunk, displaced: [i], held: [i], dispMove, inside, overlaps, ms }
 */
export function relaxRects(rects, heavies, o = {}) {
  const now = () => (globalThis.performance ?? Date).now(), t0 = now(), F = (heavies ?? []).map(footprint), wR = o.weight ?? WEIGHTS.settlement, gap = o.gap ?? RELAX_KNOBS.relaxGap.default, turn = o.turn ?? RELAX_KNOBS.relaxTurn.default;
  const R = rects.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d, yaw: r.yaw ?? 0 })), ok = o.ok ?? (() => true), within = o.within ?? (() => true), reachK = o.reach ?? RELAX_KNOBS.relaxReach.default;
  const out = { rects: R, moved: 0, meanMove: 0, maxMove: 0, shifted: 0, turned: 0, shrunk: 0, displaced: [], held: [], dispMove: 0, inside: 0, overlaps: 0, ms: 0 };
  const heavy = F.filter((f) => f.weight > wR); if (!heavy.length || !R.length) { out.ms = +(now() - t0).toFixed(2); return out; }
  const deep = (r) => { let f0 = null, worst = 0; const P = rectPts(r); for (const f of heavy) { const [hx, hz, hr] = f.box; if (Math.hypot(r.x - hx, r.z - hz) > hr + f.margin + r.w + r.d) continue; for (const [x, z] of P) { const d = f.margin - f.sd(x, z); if (d > worst) { worst = d; f0 = f; } } } return f0; };
  const held = new Set(), others = (i, r, gp, skip) => { const L = []; for (let j = 0; j < R.length; j++) if (j !== i && R[j] && !held.has(j) && !skip?.has(j) && rectsHit(r, R[j], gp)) L.push(j); return L; };
  const free = (i, r) => !deep(r) && within(r.x, r.z) && ok(i, r);
  const yaws = turn > 0 ? [0, turn / 2, -turn / 2, turn, -turn] : [0], DIRS = 24;
  /* the spots round home, nearest first, out to rad */
  const spots = (h, r0, rad, step) => { const S = [[h.x, h.z]]; for (let rr = r0; rr <= rad + 1e-6; rr += step) for (let a = 0; a < DIRS; a++) { const t = (a / DIRS) * Math.PI * 2; S.push([h.x + Math.cos(t) * rr, h.z + Math.sin(t) * rr]); } return S; };
  const victims = []; for (let i = 0; i < R.length; i++) { const f = deep(R[i]); if (f) victims.push([i, f]); }
  victims.sort((a, b) => Math.hypot(R[a[0]].x - a[1].box[0], R[a[0]].z - a[1].box[1]) - Math.hypot(R[b[0]].x - b[1].box[0], R[b[0]].z - b[1].box[1]));
  let sum = 0;
  for (const [i, f] of victims) {
    const h = { ...R[i] }, reach = reachK * f.box[2], nudge = (o.nudge ?? 0.25) * reach;
    /* a neighbour's smallest shift (and a small turn) clear of the new spot, the heavy things and everyone else */
    const shiftOf = (j, r, moved) => { const q = R[j]; for (const [qx, qz] of spots(q, 0.5, nudge, 0.5)) for (const qy of yaws) { const c = { ...q, x: qx, z: qz, yaw: q.yaw + qy * 0.5 }; if (rectsHit(c, r, gap) || deep(c)) continue;
      let hit = false; for (let k = 0; k < R.length && !hit; k++) if (k !== j && k !== i && R[k] && !held.has(k) && rectsHit(c, moved.get(k) ?? R[k], gap)) hit = true; if (!hit && within(c.x, c.z) && ok(j, c)) return c; } return null; };
    const tryAt = (w, d, withNudge) => { let tries = o.nudgeTries ?? 48;   /* the nudge is the dear part: only the nearest few spots that need it */
      for (const [x, z] of spots(h, 0.5, reach, 0.75)) for (const dy of yaws) { const r = { x, z, w, d, yaw: h.yaw + dy }; if (deep(r)) continue;
        const B = others(i, r, gap); if (B.length && (!withNudge || B.length > 3)) continue; if (!within(x, z) || !ok(i, r)) continue; if (!B.length) return { r, moves: [] };
        if (--tries < 0) return null; const moved = new Map(); let good = true; for (const j of B) { const c = shiftOf(j, r, moved); if (!c) { good = false; break; } moved.set(j, c); }
        if (good) return { r, moves: [...moved] }; }
      return null; };
    const W0 = Math.min(h.w, rects[i].wMin ?? h.w), D0 = Math.min(h.d, rects[i].dMin ?? h.d), canShrink = W0 < h.w - 1e-3 || D0 < h.d - 1e-3;
    let got = tryAt(h.w, h.d, false) ?? tryAt(h.w, h.d, true), shr = false;
    if (!got && canShrink) { got = tryAt(W0, D0, false) ?? tryAt(W0, D0, true); shr = !!got; }
    if (got) { R[i] = got.r; for (const [j, c] of got.moves) { R[j] = c; out.shifted++; } if (shr) out.shrunk++; if (Math.abs(got.r.yaw - h.yaw) > 1e-6) out.turned++; const mv = Math.hypot(got.r.x - h.x, got.r.z - h.z); out.moved++; sum += mv; out.maxMove = Math.max(out.maxMove, mv); continue; }
    /* displaced: the nearest clear spot anywhere inside the boundary at its smallest size; else held, and counted */
    let far = null; for (const [x, z] of spots(h, reach, o.extent ?? reach * 8, 1.5)) { for (const dy of yaws) { const r = { x, z, w: W0, d: D0, yaw: h.yaw + dy }; if (!deep(r) && !others(i, r, gap).length && within(x, z) && ok(i, r)) { far = r; break; } } if (far) break; }
    out.displaced.push(i); if (far) { R[i] = far; out.dispMove = Math.max(out.dispMove, +Math.hypot(far.x - h.x, far.z - h.z).toFixed(2)); } else { held.add(i); out.held.push(i); R[i] = null; }
  }
  for (let i = 0; i < R.length; i++) if (R[i]) { if (deep(R[i])) out.inside++; for (let j = i + 1; j < R.length; j++) if (R[j] && rectsHit(R[i], R[j], 0)) out.overlaps++; }
  out.meanMove = out.moved ? +(sum / out.moved).toFixed(2) : 0; out.maxMove = +out.maxMove.toFixed(2); out.ms = +(now() - t0).toFixed(2);
  return out;
}
