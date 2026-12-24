// dendrite-twigs.js: THE TWIG CLUSTERS. Growing the whole L-system to generation 7 or 8 is 17 s and 1.27 M triangles a tree (crownMode Twigs); here the tree stops at generation 4 and its tips carry INSTANCES of real finer branching, the SAME rules: the templates are subtrees of one deeper donor tree (generations 5 to 8, grown once and kept), swept as tapering tubes in a local frame (origin the attach point, +y the branch's tangent), plus their mirror images (a mirrored matrix is refused by the meshlet pipeline, so the mirror is its own geometry). Each tip gets a template by hash, a roll round its tangent, a scale that makes the cluster's first ring the tip's own radius (no seam), so a forest draws a few small geometries as static instances. const T = twigTemplates(donorBundle, { variants: 4, from: 5 }) -> { variants: [{ pos, nrm, u, v, shade, idx, tris, rootRad, ring }], mirrored: same, ms } const P = twigPlacements(treeBundle, T, { seed }) -> { variant: Uint8Array (0..2n-1, odd = mirrored), mat: Float32Array (16 per instance, column-major), n, ms }
import * as F from './field-ops.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const h3 = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** any unit vector perpendicular to t */
const perp = (t) => unit(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));

export function twigTemplates(B, o = {}) {
  const t0 = performance.now(), P = B.net.pts, par = B.net.parent, lev = B.level, N = P.length, from = o.from ?? 5, nv = o.variants ?? 4, depth = o.uDepth ?? 8;
  const kids = Array.from({ length: N }, () => []); for (let i = 0; i < N; i++) if (par[i] >= 0) kids[par[i]].push(i);
  const roots = []; for (let i = 0; i < N; i++) if (lev[i] === from && par[i] >= 0 && lev[par[i]] < from && !B.trunkOf[i]) roots.push(i);
  const countSub = (r) => { const st = [r]; let n = 0; while (st.length) { const j = st.pop(); n++; for (const k of kids[j]) st.push(k); } return n; };
  const sized = roots.map((r) => [countSub(r), r]).sort((a, b) => a[0] - b[0]);
  // the templates: subtrees from the larger half (the full finer branching), spread over the size ranks
  const pick = []; for (let k = 0; k < nv; k++) pick.push(sized[Math.min(sized.length - 1, Math.floor(sized.length * (0.5 + 0.45 * (k + 0.5) / nv)))][1]);
  const variants = [];
  for (const r of pick) {
    const e = par[r], A = P[e], t = unit(sub(P[r], A)), bx = perp(t), bz = cross(bx, t), ids = [e], st = [r]; while (st.length) { const j = st.pop(); ids.push(j); for (const k of kids[j]) st.push(k); }
    /* the cluster's branching spread grow times wider and longer from its attach point, radii kept (so the seam and the tip's own radius stay); with thick it reads as the cards' mass */
    const gr = o.grow ?? 1, at = new Map(ids.map((id, k) => [id, k])), pts = ids.map((id) => { const d = sub(P[id], A); return [gr * (d[0] * bx[0] + d[1] * bx[1] + d[2] * bx[2]), gr * (d[0] * t[0] + d[1] * t[1] + d[2] * t[2]), gr * (d[0] * bz[0] + d[1] * bz[1] + d[2] * bz[2])]; });
    /* the finer generations' radius times thick (the attach ring and the root stay, so the seam is unchanged); sub-pixel twigs cover in proportion to their width */
    const thick = o.thick ?? 1, parent = ids.map((id, k) => (k === 0 ? -1 : at.get(par[id]))), rad = Float64Array.from(ids, (id) => B.rad[id]), level = ids.map((id) => lev[id]);
    if (thick !== 1) for (let k = 2; k < ids.length; k++) rad[k] = Math.min(rad[k] * thick, rad[parent[k]]);   /* never thicker than its parent (ids run parents first) */
    const net = { pts, parent, order: new Float64Array(ids.length).fill(1) }; net.tips = F.retip(parent).tips;
    /* the colour share as the lace cards spend it (coral to its highlight over the cluster's first 60 percent, pale only on the last twigs, the card shader's depth ramp in the body's u), not pale from the root */
    const uTips = (i) => 0.3 + 0.7 * Math.pow(clamp(level[i] / depth, 0, 1), 0.8), uCards = (i) => { const d = clamp((level[i] - from) / Math.max(1, depth - from), 0, 1); return d < 0.6 ? 0.35 + 0.2 * d / 0.6 : 0.55 + 0.45 * ((d - 0.6) / 0.4) ** 2; };
    const uOf = o.tone === 'cards' ? uCards : uTips, mkTube = (keep, sides) => F.netTubes(net, { tol: 0, rad, keep, sides, u: uOf, v: () => 1, shade: () => 0.9 });
    const a = mkTube((i) => i > 0 && level[i] <= from + 1, 4), b = mkTube((i) => i > 0 && level[i] > from + 1, 3), parts = [a, b].filter((m) => m && m.idx.length);
    const nvTot = parts.reduce((s, m) => s + m.pos.length / 3, 0), niTot = parts.reduce((s, m) => s + m.idx.length, 0), M = { pos: new Float32Array(nvTot * 3), nrm: new Float32Array(nvTot * 3), u: new Float32Array(nvTot), v: new Float32Array(nvTot), shade: new Float32Array(nvTot).fill(0.9), idx: new Uint32Array(niTot) };
    let v0 = 0, i0 = 0; for (const m of parts) { const n = m.pos.length / 3; M.pos.set(m.pos, v0 * 3); M.nrm.set(m.nrm, v0 * 3); M.u.set(m.u, v0); M.v.set(m.v, v0); for (let k = 0; k < m.idx.length; k++) M.idx[i0 + k] = m.idx[k] + v0; v0 += n; i0 += m.idx.length; }
    M.tris = niTot / 3; M.rootRad = B.rad[r]; M.ring = Math.min(B.rad[e], B.rad[r] * 1.15); M.points = ids.length; variants.push(M);
  }
  const mirrored = variants.map((M) => { const m = { ...M, pos: Float32Array.from(M.pos), nrm: Float32Array.from(M.nrm), idx: Uint32Array.from(M.idx) }; for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] = -m.pos[i]; m.nrm[i] = -m.nrm[i]; } for (let i = 0; i < m.idx.length; i += 3) { const t2 = m.idx[i + 1]; m.idx[i + 1] = m.idx[i + 2]; m.idx[i + 2] = t2; } return m; });
  return { variants, mirrored, roots: roots.length, ms: Math.round(performance.now() - t0) };
}

export function twigPlacements(B, T, o = {}) {   // o: seed, jitter, density (1 = the tips only; 4 = four times the clusters: the rest on side points along generations `from` up), from, smin, smax (the side clusters' scale across the crown, small inside, large outside)
  const t0 = performance.now(), P = B.net.pts, par = B.net.parent, N = P.length, kids = new Int32Array(N), seed = o.seed ?? 1, nv = T.variants.length, jit = o.jitter ?? 0.1;
  for (let i = 0; i < N; i++) if (par[i] >= 0) kids[par[i]]++;
  const tips = []; for (let i = 0; i < N; i++) if (!kids[i] && par[i] >= 0 && !B.trunkOf[i]) tips.push(i);
  const mat = new Float32Array(tips.length * 16), variant = new Uint8Array(tips.length);
  tips.forEach((i, n) => {
    const t = unit(sub(P[i], P[par[i]])), bx = perp(t), by = cross(bx, t), roll = h3(i, seed, 3) * Math.PI * 2, c = Math.cos(roll), s = Math.sin(roll);
    let X = [bx[0] * c + by[0] * s, bx[1] * c + by[1] * s, bx[2] * c + by[2] * s]; const Z = cross(X, t), vi = Math.floor(h3(i, seed, 5) * nv * 2) % (nv * 2), T0 = vi & 1 ? T.mirrored[vi >> 1] : T.variants[vi >> 1];
    const k = (B.rad[i] / Math.max(1e-6, T0.ring)) * (1 - jit + 2 * jit * h3(i, seed, 7)), m = n * 16;
    mat.set([X[0] * k, X[1] * k, X[2] * k, 0, t[0] * k, t[1] * k, t[2] * k, 0, Z[0] * k, Z[1] * k, Z[2] * k, 0, P[i][0], P[i][1], P[i][2], 1], m); variant[n] = vi;
  });
  // SIDE CLUSTERS: points along the branches between generation `from` and the tips, each carrying a cluster that leaves the branch at a tilt and a roll, leaning outward from the crown's middle; its scale runs from smin inside to smax at the crown's rim, with a hashed spread, so the crown fills out in depth instead of ending in a shell of tips
  const density = o.density ?? 1, from = o.from ?? 2, smin = o.smin ?? 0.6, smax = o.smax ?? 1.6, side = [];
  if (density > 1) {
    const C = B.crown ?? [0, 3, 0], lev = B.level; let maxL = 0; for (const i of tips) maxL = Math.max(maxL, lev[i]);
    const cand = []; for (let i = 0; i < N; i++) if (kids[i] > 0 && par[i] >= 0 && !B.trunkOf[i] && lev[i] >= from && lev[i] < maxL) cand.push(i);
    const dist = (i) => Math.hypot(P[i][0] - C[0], P[i][1] - C[1], P[i][2] - C[2]), ds = tips.map(dist).sort((a, b) => a - b), R = ds[Math.floor(ds.length * 0.9)] || 1;
    const pr = Math.min(1, ((density - 1) * tips.length) / Math.max(1, cand.length));
    for (const i of cand) if (h3(i, seed, 11) < pr) side.push(i);
    const sm = new Float32Array(side.length * 16), sv = new Uint8Array(side.length);
    side.forEach((i, n) => {
      const t0 = unit(sub(P[i], P[par[i]])), bx = perp(t0), by = cross(bx, t0), a = (25 + 45 * h3(i, seed, 13)) * Math.PI / 180, ph = h3(i, seed, 17) * Math.PI * 2, out = unit(sub(P[i], C));
      let d = [0, 1, 2].map((k) => t0[k] * Math.cos(a) + (bx[k] * Math.cos(ph) + by[k] * Math.sin(ph)) * Math.sin(a)); d = unit([0, 1, 2].map((k) => d[k] + out[k] * 0.5));
      const bx2 = perp(d), by2 = cross(bx2, d), roll = h3(i, seed, 19) * Math.PI * 2, c = Math.cos(roll), s = Math.sin(roll), X = [0, 1, 2].map((k) => bx2[k] * c + by2[k] * s), Z = cross(X, d);
      const vi = Math.floor(h3(i, seed, 23) * nv * 2) % (nv * 2), o01 = clamp(dist(i) / R, 0, 1), k = (smin + (smax - smin) * o01) * (0.85 + 0.3 * h3(i, seed, 29)), m = n * 16;
      sm.set([X[0] * k, X[1] * k, X[2] * k, 0, d[0] * k, d[1] * k, d[2] * k, 0, Z[0] * k, Z[1] * k, Z[2] * k, 0, P[i][0], P[i][1], P[i][2], 1], m); sv[n] = vi;
    });
    const all = new Float32Array((tips.length + side.length) * 16), av = new Uint8Array(tips.length + side.length); all.set(mat, 0); all.set(sm, tips.length * 16); av.set(variant, 0); av.set(sv, tips.length);
    return { variant: av, mat: all, n: tips.length + side.length, tipsN: tips.length, sideN: side.length, ms: Math.round(performance.now() - t0) };
  }
  return { variant, mat, n: tips.length, tipsN: tips.length, sideN: 0, ms: Math.round(performance.now() - t0) };
}

/* THE BAKE: the tree's body and every placed cluster as ONE mesh (field-ops' shape): each template vertex through its instance matrix (column-major, rotation x scale, so normals turn by the same matrix and are renormalised); the mirror images are their own geometries (odd variants), so no winding flips are needed here. geoms[vi] as the worker lists them. */
export function bakeClusters(bodyParts, geoms, Pl) {
  const body = bodyParts.filter((m) => m && m.idx.length); let nv = body.reduce((a, m) => a + m.pos.length / 3, 0), ni = body.reduce((a, m) => a + m.idx.length, 0);
  for (let n = 0; n < Pl.n; n++) { const g = geoms[Pl.variant[n]]; nv += g.pos.length / 3; ni += g.idx.length; }
  const o = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), u: new Float32Array(nv), v: new Float32Array(nv), shade: new Float32Array(nv).fill(0.9), xs: new Float32Array(nv), idx: new Uint32Array(ni) };
  let v0 = 0, i0 = 0;
  for (const m of body) { const c = m.pos.length / 3; o.pos.set(m.pos, v0 * 3); o.nrm.set(m.nrm, v0 * 3); o.u.set(m.u, v0); o.v.set(m.v, v0); if (m.shade) o.shade.set(m.shade, v0); for (let k = 0; k < m.idx.length; k++) o.idx[i0 + k] = m.idx[k] + v0; v0 += c; i0 += m.idx.length; }
  const M = Pl.mat;
  for (let n = 0; n < Pl.n; n++) {
    const g = geoms[Pl.variant[n]], b = n * 16, c = g.pos.length / 3, sc = Math.hypot(M[b], M[b + 1], M[b + 2]) || 1;
    for (let k = 0; k < c; k++) {
      const x = g.pos[k * 3], y = g.pos[k * 3 + 1], z = g.pos[k * 3 + 2], nx = g.nrm[k * 3], ny = g.nrm[k * 3 + 1], nz = g.nrm[k * 3 + 2], d = (v0 + k) * 3;
      o.pos[d] = M[b] * x + M[b + 4] * y + M[b + 8] * z + M[b + 12]; o.pos[d + 1] = M[b + 1] * x + M[b + 5] * y + M[b + 9] * z + M[b + 13]; o.pos[d + 2] = M[b + 2] * x + M[b + 6] * y + M[b + 10] * z + M[b + 14];
      o.nrm[d] = (M[b] * nx + M[b + 4] * ny + M[b + 8] * nz) / sc; o.nrm[d + 1] = (M[b + 1] * nx + M[b + 5] * ny + M[b + 9] * nz) / sc; o.nrm[d + 2] = (M[b + 2] * nx + M[b + 6] * ny + M[b + 10] * nz) / sc;
      o.u[v0 + k] = g.u[k]; o.v[v0 + k] = g.v[k];
    }
    for (let k = 0; k < g.idx.length; k++) o.idx[i0 + k] = g.idx[k] + v0; v0 += c; i0 += g.idx.length;
  }
  o.tris = ni / 3; return o;
}

/* THE BAKE IN CHUNKS: the same bake as several meshes of about chunkTris triangles (the body with the first), so a drawing pipeline that clusters a geometry in one main-thread task (r187 meshlets: about 11 s for 4.6 M triangles) does it in short ones, a chunk at a time. -> [mesh, mesh,...] */
export function bakeChunks(bodyParts, geoms, Pl, chunkTris = 400000) {
  const out = []; let from = 0, tris = 0, first = true;
  const flush = (to) => { if (to <= from && !first) return; const sub = { n: to - from, variant: Pl.variant.subarray(from, to), mat: Pl.mat.subarray(from * 16, to * 16) }; out.push(bakeClusters(first ? bodyParts : [], geoms, sub)); first = false; from = to; tris = 0; };
  for (let n = 0; n < Pl.n; n++) { tris += geoms[Pl.variant[n]].tris; if (tris >= chunkTris) flush(n + 1); }
  flush(Pl.n); return out.filter((m) => m.idx.length);
}
