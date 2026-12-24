// frames.js: a tree as a list of branch frames, the one input every tree part takes. frame = { p: [x, y, z], dir: [x, y, z] (unit, the way the branch grows), r (m, the branch's radius there), t (0 root.. 1 farthest tip, along the paths), tip (1 for a branch end), id, parent (id or -1), trunk (1 on the root-to-crown path) } framesFromNet(net, { rRoot, rTip, pipe }) a field network (components/field-ops.js shortestPathTree and its forks: the coral and organic trees) framesFromSkeleton(skel) a botany tree's skeleton (botany/build.js buildTree(...).skel): its stems of [x, y, z, r] points framesStats(frames) { count, tips, trunk, height, spread } for the bill Pure data (no three.js): usable in Node and in workers.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function framesFromNet(net, o = {}) {
  const rRoot = o.rRoot ?? 0.08, rTip = o.rTip ?? 0.004, pipe = o.pipe ?? 3, n = net.pts.length, frames = new Array(n), kids = new Int32Array(n);
  for (let i = 0; i < n; i++) if (net.parent[i] >= 0) kids[net.parent[i]]++;
  for (let i = 0; i < n; i++) {
    const par = net.parent[i], pp = par >= 0 ? net.pts[par] : null, q = net.pts[i], d = pp ? sub(q, pp) : [0, 1, 0], t = net.order?.[i] ?? 0;
    frames[i] = { p: [q[0], q[1], q[2]], dir: len(d) > 1e-9 ? unit(d) : [0, 1, 0], r: rTip + (rRoot - rTip) * Math.pow(1 - t, pipe), t, tip: par >= 0 && kids[i] === 0 ? 1 : 0, id: i, parent: par, trunk: 0 };
  }
  /* the trunk: the chain from the root to the highest crown tip */
  let top = -1; for (let i = 0; i < n; i++) if (frames[i].tip && (top < 0 || frames[i].p[1] > frames[top].p[1])) top = i;
  for (let i = top; i >= 0; i = frames[i].parent) frames[i].trunk = 1;
  return frames;
}

export function framesFromSkeleton(skel) {
  const frames = [], base = new Map(), hasKid = new Set();
  const parentOf = (st) => (st.colonized ? st.pstem : st.parent?.id ?? st.pstem ?? null), attachOf = (st, pp) => (st.colonized ? st.attachK : Math.min(Math.round((st.t ?? 0) * (pp.pts.length - 1)), pp.pts.length - 1));
  const byId = new Map(skel.stems.map((st) => [st.id, st]));
  for (const st of skel.stems) { const pi = parentOf(st); if (pi != null) hasKid.add(pi); }
  for (const st of skel.stems) {
    base.set(st.id, frames.length);
    st.pts.forEach((q, k) => {
      const d = st.dirs?.[k] ?? [0, 1, 0], last = k === st.pts.length - 1;
      frames.push({ p: [q[0], q[1], q[2]], dir: unit(d), r: q[3] ?? 0.01, t: 0, tip: last && !hasKid.has(st.id) ? 1 : 0, id: frames.length, parent: k > 0 ? frames.length - 1 : (parentOf(st) != null && base.has(parentOf(st)) ? base.get(parentOf(st)) + (attachOf(st, byId.get(parentOf(st))) ?? 0) : -1), trunk: st.level === 0 ? 1 : 0 });
    });
  }
  let mx = 1e-9; const dist = new Float64Array(frames.length);
  for (let i = 0; i < frames.length; i++) { const par = frames[i].parent; if (par >= 0 && par < i) { dist[i] = dist[par] + len(sub(frames[i].p, frames[par].p)); mx = Math.max(mx, dist[i]); } }
  frames.forEach((f, i) => { f.t = dist[i] / mx; });
  return frames;
}

export function framesStats(frames) {
  let tips = 0, trunk = 0, top = -1e9, lo = 1e9, sx = 0, sz = 0;
  for (const f of frames) { tips += f.tip; trunk += f.trunk; top = Math.max(top, f.p[1]); lo = Math.min(lo, f.p[1]); }
  for (const f of frames) if (f.tip) { sx = Math.max(sx, Math.abs(f.p[0])); sz = Math.max(sz, Math.abs(f.p[2])); }
  return { count: frames.length, tips, trunk, height: top - lo, spread: Math.max(sx, sz) };
}
