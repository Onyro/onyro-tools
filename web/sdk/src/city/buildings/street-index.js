// street-index.js. const SX = streetSegIndex(streets, { cell: 32, pad: 26 }) pad: the longest reach anyone asks (a facade reaches half a street width + 13 m, a street's own width + 0.2 m) SX.near(x, z) -> [{ a, b, si }] the segments in the point's cell (every segment within pad of the cell's points is in it) SX.closest(x, z, only?) -> Map(si -> { d, p }) the closest point of each street that has a segment near the point (same numbers as scanning the whole line, for the streets that matter)
export function streetSegIndex(streets, { cell = 32, pad = 26 } = {}) {
  const grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  streets.forEach((st, si) => { for (let i = 0; i < st.line.length - 1; i++) { const a = st.line[i], b = st.line[i + 1], s = { a, b, si };
    for (let x = Math.floor((Math.min(a[0], b[0]) - pad) / cell); x <= Math.floor((Math.max(a[0], b[0]) + pad) / cell); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - pad) / cell); z <= Math.floor((Math.max(a[1], b[1]) + pad) / cell); z++) { const k = key(x, z); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); } } });
  const near = (x, z) => grid.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? [];
  const closest = (x, z) => { const out = new Map(); for (const s of near(x, z)) { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz, t = L2 ? Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2)) : 0, px = s.a[0] + dx * t, pz = s.a[1] + dz * t, d = Math.hypot(x - px, z - pz), o = out.get(s.si); if (!o || d < o.d) out.set(s.si, { d, p: [px, pz] }); } return out; };
  return { near, closest };
}
