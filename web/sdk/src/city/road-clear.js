// road-clear.js: the check that no building stands on a carriageway or a pavement. Pure JS, no three.js. footprintsOnRoads(plan, { tol }) -> { count, of, worst, samples: [{ plot, style, type, street, kind, over }] } A street is drawn as its centre line with width, and a pavement of PAVEMENT[kind] metres each side (boulevard 5.5, main 2.8, high 3, residential 1.8; lanes and alleys have none): the road polygon is the line widened by width/2 + pavement. A footprint overlaps it when any of its corners, or any point along its edges (every metre), or its centre lies inside that widening by more than `tol` (default 5 cm). `over` is how many metres it reaches in. The plan's own footprints (every plot, the hero, the walls and gates of a town wall excepted: they are the wall, built across gates on purpose) are checked against every street except stairs, canals and farm tracks (a track is the way to a farm, not a road). The same function answers the node tests and the page test (?citytest=1).
export const PAVEMENT = { boulevard: 5.5, main: 2.8, high: 3, residential: 1.8 };
export const SKIP_KINDS = new Set(['stairs', 'canal']);
const G = 30, key = (i, j) => i * 73856093 ^ j * 19349663;
export function roadIndex(streets) {
  const grid = new Map(), segs = [];
  streets.forEach((st, si) => { if (SKIP_KINDS.has(st.kind) || st.track) return; const half = st.width / 2 + (PAVEMENT[st.kind] ?? 0);
    for (let i = 0; i < st.line.length - 1; i++) { const a = st.line[i], b = st.line[i + 1], s = { ax: a[0], az: a[1], bx: b[0], bz: b[1], half, si, kind: st.kind }; segs.push(s);
      for (let x = Math.floor((Math.min(a[0], b[0]) - half) / G); x <= Math.floor((Math.max(a[0], b[0]) + half) / G); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - half) / G); z <= Math.floor((Math.max(a[1], b[1]) + half) / G); z++) { const k = key(x, z); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); } } });
  /** how far (m) the point reaches into the nearest road polygon (0 or less: clear); the street and kind that holds it */
  const into = (x, z) => { let best = -1e9, hit = null; for (const s of grid.get(key(Math.floor(x / G), Math.floor(z / G))) ?? []) { const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1; let t = ((x - s.ax) * dx + (z - s.az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t), o = s.half - d; if (o > best) { best = o; hit = s; } } return { over: best, hit }; };
  return { into, segs };
}
export function footprintsOnRoads(plan, { tol = 0.05, includeHero = true } = {}) {
  const R = roadIndex(plan.streets ?? []), bad = []; let n = 0, worst = 0;
  for (const f of plan.footprints ?? []) {
    if (!f.polygon || f.polygon.length < 3 || f.use === 'park' || (f.hero && !includeHero) || /^(citywall|walltower|gatehouse)$/.test(f.type ?? '')) continue; n++;
    const P = f.polygon; let over = -1e9, hit = null; const test = (x, z) => { const r = R.into(x, z); if (r.over > over) { over = r.over; hit = r.hit; } };
    let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } test(cx / P.length, cz / P.length);
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L)); for (let j = 0; j < k; j++) test(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k); }
    if (over > tol) { bad.push({ plot: f.plot ?? null, style: f.style, type: f.type, street: hit?.si, kind: hit?.kind, over: +over.toFixed(2), at: [+(cx / P.length).toFixed(1), +(cz / P.length).toFixed(1)] }); worst = Math.max(worst, over); }
  }
  return { count: bad.length, of: n, worst: +worst.toFixed(2), samples: bad.slice(0, 8) };
}
