// Packing the strands of a recipe into the typed arrays the solver reads (core.js createPool), and merging several packed chunks.
// Pure JS, no three.js: it runs in the build workers (worker.js) as well as on the main thread, and its output is made of typed arrays that transfer between threads without a copy.
//
//   packStrands(strands, S)        -> { N, S, sd, rest, state, levels, remap, strands }       strands sorted by level (parents first), one dispatch range per level
//   mergePacked([packed, ...])     -> one packed (chunk parents / proxies / skin references shifted), levels stay one range per chunk and level
//
// Layout (everything vec4 so a pool uses 6 storage bindings): see core.js.
//   sd     S_SD vec4 per strand: [root.xyz, rscale] [stiff, windK, phase, rank] [proxy, parent, attachU, around] [axisX, axisZ, sideAng, rand] [gravity, damp, wobble, pinEnd] [net, 0, 0, 0]
//   rest   1 vec4 per particle: offset from the strand's rest root, w = breathing weight   (a skinned strand: [particle a, particle b, t, offset])
//   state  2 vec4 per particle: position, previous position
export const S_SD = 6;

export function packStrands(defStrands, S) {
  const S1 = S + 1, lvl = (s) => (s.skin ? 99 : s.level ?? 0), order = defStrands.map((s, i) => i).sort((a, b) => lvl(defStrands[a]) - lvl(defStrands[b]) || a - b), remap = new Int32Array(defStrands.length);
  order.forEach((o, n) => { remap[o] = n; });
  const N = order.length, P = N * S1, strands = order.map((o) => defStrands[o]);
  const sd = new Float32Array(N * S_SD * 4), rest = new Float32Array(P * 4), state = new Float32Array(P * 8), levels = [];
  strands.forEach((s, n) => {
    const o = n * S_SD * 4; sd.set([s.root[0], s.root[1], s.root[2], s.rscale ?? 1], o);   // w = radius scale of the sweeps (a trunk is thicker than its twigs)
    sd.set([s.stiff ?? 0.05, s.windK ?? 1, s.phase ?? 0, s.rank ?? 0], o + 4);
    sd.set([s.proxy ?? 0, s.driver != null ? -2 - s.driver : s.parent != null && s.parent >= 0 ? remap[s.parent] : -1, s.attachU ?? 0, s.around ?? 0], o + 8);
    sd.set([s.axis?.[0] ?? s.root[0], s.axis?.[1] ?? s.root[2], s.sideAng ?? 0, s.rand ?? 0], o + 12);
    sd.set([s.gravity ?? 0, s.damp ?? 0.96, s.wobble ?? 0, s.pinEnd ? 1 : 0], o + 16);
    sd.set([s.net ?? 0, s.skin ? 1 : 0, 0, 0], o + 20);                                        // x = takes part in the hash grid (separation / fusing)
    if (s.skin) s.skin.forEach((q, k) => rest.set([remap[q.as] * S1 + q.ak, remap[q.bs] * S1 + q.bk, q.t, q.off ?? 0], (n * S1 + k) * 4)); else rest.set(s.rest, n * S1 * 4);   // a skinned strand: rest = [particle a, particle b, t, offset] (a point on the edge a-b of the body)
    for (let k = 0; k <= S; k++) { const r = (n * S1 + k) * 8, q = k * 4; for (let c = 0; c < 3; c++) { state[r + c] = s.skin ? 0 : s.root[c] + s.rest[q + c]; state[r + 4 + c] = state[r + c]; } }
    const l = lvl(s); (levels[l] ??= { start: n, count: 0, skin: !!s.skin }).count++;
  });
  strands.forEach((s, n) => { if (!s.skin) return; for (let k = 0; k <= S; k++) { const q = s.skin[k], ia = (remap[q.as] * S1 + q.ak) * 8, ib = (remap[q.bs] * S1 + q.bk) * 8, r = (n * S1 + k) * 8; const p = [0, 1, 2].map((c) => state[ia + c] * (1 - q.t) + state[ib + c] * q.t); const rx = p[0] - (s.axis?.[0] ?? 0), rz = p[2] - (s.axis?.[1] ?? 0), rl = Math.hypot(rx, rz) || 1; p[0] += rx / rl * (q.off ?? 0); p[2] += rz / rl * (q.off ?? 0); for (let c = 0; c < 3; c++) { state[r + c] = p[c]; state[r + 4 + c] = p[c]; } } });
  return { N, S, sd, rest, state, levels: levels.filter(Boolean), remap, strands };
}

/** Concatenate packed chunks (each built for its own proxies). parts[k].nProx is the number of proxies the chunk covers; sel[style] lists are shifted, parents and skin references too. */
export function mergePacked(parts) {
  if (parts.length === 1) return parts[0];
  const S = parts[0].S, S1 = S + 1, N = parts.reduce((n, p) => n + p.N, 0), sd = new Float32Array(N * S_SD * 4), rest = new Float32Array(N * S1 * 4), state = new Float32Array(N * S1 * 8), levels = [], nsel = parts[0].sel?.length ?? 0, sel = Array.from({ length: nsel }, () => []);
  let bs = 0, bp = 0;
  for (const p of parts) {
    sd.set(p.sd, bs * S_SD * 4); rest.set(p.rest, bs * S1 * 4); state.set(p.state, bs * S1 * 8);
    for (let n = 0; n < p.N; n++) { const o = (bs + n) * S_SD * 4 + 8; sd[o] += bp; if (sd[o + 1] >= 0) sd[o + 1] += bs; }
    for (const l of p.levels) { if (l.skin) for (let n = l.start; n < l.start + l.count; n++) for (let k = 0; k <= S; k++) { const r = ((bs + n) * S1 + k) * 4; rest[r] += bs * S1; rest[r + 1] += bs * S1; } levels.push({ start: l.start + bs, count: l.count, skin: l.skin }); }
    p.sel?.forEach((a, k) => { for (let i = 0; i < a.length; i++) sel[k].push(a[i] + bs); });
    bs += p.N; bp += p.nProx ?? 0;
  }
  return { N, S, sd, rest, state, levels, sel: sel.map((a) => Uint32Array.from(a)), nProx: bp, strands: null };
}

/** The strand objects of a packed set, made on demand (a few recipes' extras read pool.strands[n].root / .rest; the solver itself never needs them). */
export function lazyStrands(packed) {
  const { S, sd, rest } = packed, S1 = S + 1; let cache = null;
  return () => cache ??= Array.from({ length: packed.N }, (_, n) => { const o = n * S_SD * 4; return { root: [sd[o], sd[o + 1], sd[o + 2]], rest: rest.subarray(n * S1 * 4, (n + 1) * S1 * 4), rscale: sd[o + 3], level: 0 }; });
}
