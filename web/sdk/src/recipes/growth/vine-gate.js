// vine-gate.js: the stage gate for ivy and any other climber made of paths. The ivy (vines.js) is solved once for the whole surface; this decides how much of each vine shows. Every path has a FRONT, a distance along its vine from its foot: - a vine shows only where the surface under it has been painted: it starts at its first vertex whose stage is over the vine's own threshold (spread over the vines, so a stroke's edge opens in a scatter), even when its foot is on unpainted stone (the part before it stays hidden, fading in over a short length), - the front then climbs at a steady pace (about half a metre a second, each vine its own pace), eased as it nears where it may go, - and it stops at the edge of the stroke: the front may not pass a vertex whose stage is still below the threshold, so brushing the lower half of a column makes ivy run up to the line and wait there, - a branch starts only when its parent's front has passed the branch point, - where the stage falls (Clear) the front draws back at twice the pace: the vine withdraws, it does not vanish. The front is written into one vertex attribute `gst` (0..1, per vertex of the stems and the leaves): the gated materials of growth/flora.js read it in place of the global grow uniform, so the whole ivy stays two draw calls and two shaders. The CPU work is the front of each path (a few hundred numbers) and the `gst` of the vertices on the paths that moved. const gate = createVineGate(items, geos, stage) items: [{ parent, gt0, pd, av, s0, s1, l0, l1 }] per path (parent index or -1, the distance of its first vertex from the root of its vine, the distance of each path vertex, the surface vertex under each (proximity.js nearestVertex), and the vertex ranges it owns in the stem and leaf geometries); geos: { stems, leaves }; stage: the Float32Array of the surface's `stage` gate.update(dt) -> true when any vertex changed gate.settle() put every front where it may go now (tests) gate.reduced = true five times quicker gate.stats() { paths, started, climbing, reachedPct, vertsWritten }
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), hash = (i, s) => { let h = (Math.imul(i + 1, 2654435761) ^ Math.imul(s, 40503)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
export const VINE_GATE = { soft: 0.32, speed: 0.5, ease: 0.45, threshold: [0.15, 0.35], pace: [0.8, 1.25] };

export function createVineGate(items, geos, stage, o = {}) {
  const T = { ...VINE_GATE, ...o }, n = items.length, F = new Float32Array(n), S0 = new Float32Array(n), hid = items.map((it) => it.gt0 - 0.1);
  items.forEach((it, i) => { F[i] = hid[i]; S0[i] = it.gt0; it.thr = T.threshold[0] + (T.threshold[1] - T.threshold[0]) * hash(i, 1); it.pace = T.pace[0] + (T.pace[1] - T.pace[0]) * hash(i, 2); });
  let quick = 1, lastMs = 0, vertsWritten = 0;
  /** where this vine may show: [the distance of its first painted vertex, the distance its front may reach], or null (nothing painted under it, or its parent has not reached the branch) */
  const spanOf = (it) => {
    const av = it.av, k0 = av.length; if (it.parent >= 0 && F[it.parent] < it.gt0 + 0.02) return null;
    let a = -1; for (let k = 0; k < k0; k++) if (stage[av[k]] >= it.thr) { a = k; break; } if (a < 0) return null;
    let k = a; while (k + 1 < k0 && stage[av[k + 1]] >= it.thr) k++;
    return [it.pd[a], it.pd[k] + (k === k0 - 1 ? T.soft * 1.1 : T.soft * 0.6)];
  };
  const write = (geo, a, b, f, s0) => {
    if (!geo || b <= a) return; const gm = geo.attributes.gm.array, gs = geo.attributes.gst.array, inv = 1 / T.soft;
    for (let v = a; v < b; v++) { const x = gm[v * 4]; gs[v] = clamp((f - x) * inv, 0, 1) * clamp((x - s0) * inv + 1, 0, 1); }
    vertsWritten += b - a;
  };
  const put = (it, i) => { write(geos.stems, it.s0, it.s1, F[i], S0[i]); write(geos.leaves, it.l0, it.l1, F[i], S0[i]); };
  function update(dt) {
    if (dt <= 0) return false; const t0 = performance.now(); let any = false; vertsWritten = 0;
    for (let i = 0; i < n; i++) {
      const it = items[i], sp = spanOf(it), f = F[i]; let g = f, s0 = S0[i];
      if (sp) {
        // nothing shows before the first painted vertex, so the front may start there at once
        s0 = sp[0]; if (g < s0 - 0.02) g = s0 - 0.02;
        if (sp[1] > g + 1e-4) g = Math.min(sp[1], g + Math.min(T.speed * it.pace * quick * dt, (sp[1] - g) * (1 - Math.exp(-dt * quick / T.ease)) + 0.002 * quick * dt));
        else if (sp[1] < g - 1e-4) g = Math.max(sp[1], g - 2 * T.speed * quick * dt);
      } else if (g > hid[i] + 1e-4) g = Math.max(hid[i], g - 2 * T.speed * quick * dt);
      if (g === f && s0 === S0[i]) continue;
      F[i] = g; S0[i] = s0; any = true; put(it, i);
    }
    if (any) { for (const geo of [geos.stems, geos.leaves]) if (geo) geo.attributes.gst.needsUpdate = true; }
    lastMs = performance.now() - t0; return any;
  }
  function settle() { for (let i = 0; i < n; i++) { const it = items[i], sp = spanOf(it); if (sp) { S0[i] = sp[0]; F[i] = sp[1]; } else F[i] = hid[i]; put(it, i); } for (const geo of [geos.stems, geos.leaves]) if (geo) geo.attributes.gst.needsUpdate = true; }
  return {
    update, settle, get reduced() { return quick > 1; }, set reduced(v) { quick = v ? 5 : 1; },
    stats() { let started = 0, climbing = 0, reached = 0; for (let i = 0; i < n; i++) { const it = items[i], end = it.pd[it.pd.length - 1] + T.soft; if (F[i] > hid[i] + 0.05) started++; if (F[i] > hid[i] + 0.05 && F[i] < end - 0.01) climbing++; if (F[i] >= end - 0.01) reached++; } return { paths: n, started, climbing, reachedPct: n ? +(100 * reached / n).toFixed(1) : 0, lastUpdateMs: +lastMs.toFixed(3), vertsWritten }; },
  };
}
