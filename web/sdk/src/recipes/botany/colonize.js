// Space colonization, our own implementation: attractor points fill a crown envelope; every iteration each attractor pulls on its nearest branch node within the influence radius dI; nodes that are pulled grow a new node one step D toward the average pull; attractors closer than the kill distance dK to any node are removed. The result are branch chains (new stems) attached to the nodes of the scaffold that Weber & Penn made, so the crown fills its envelope the way a real one fills the light. colonize(skeleton, envelope, opts, rng) -> adds stems to skeleton.stems (their level = opts.level), returns { added, iterations, attractors, chains } envelope = { c: [x, y, z], rx, ry, rz, kind: 'ellipsoid' | 'dome' | 'umbrella' | 'cone' | 'weeping', cut?: y below which there are no attractors } opts = { n, dI, dK, D, tropism: [x, y, z], maxIter, level, fromLevel, shell, maxNodes }
import { norm, sub, add, mul } from './math.js';

const inside = (e, x, y, z) => {
  const dx = (x - e.c[0]) / e.rx, dy = (y - e.c[1]) / e.ry, dz = (z - e.c[2]) / e.rz;
  switch (e.kind) {
    case 'cone': { const t = (dy + 1) / 2; return t >= 0 && t <= 1 && Math.hypot(dx, dz) < (1 - t * 0.92); }
    case 'umbrella': return dy > -1 && dy < 1 && Math.hypot(dx, dz) < Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(dy, 0), 2))) * (dy < 0 ? 1 + 0.35 * dy : 1);
    case 'weeping': return dx * dx + dy * dy + dz * dz < 1 && dy > -(0.35 + 0.65 * (1 - Math.hypot(dx, dz)));
    case 'clouds': return lobeR(e, x, y, z) < 1;
    case 'column': return columnShare(e, x, y, z) < 1;
    default: return dx * dx + dy * dy + dz * dz < 1;
  }
};
/* 'column' (an Italian cypress, a Lombardy poplar): the radius at height share t of the envelope, widest at e.widest (0.35), from 0.72 at the foot, narrowing to the tip as ((1 - t) / (1 - widest)) ^ (0.85 taper) */
export const columnR = (e, t) => { const w = e.widest ?? 0.35; if (t < 0 || t > 1) return 0; return t < w ? 0.72 + 0.28 * Math.sin((Math.PI / 2) * (t / w)) : Math.pow((1 - t) / (1 - w), 0.85 * (e.taper ?? 1)); };
// THE FLAME: a 'column' envelope with e.flame carries bulges along its height, an elliptic section, a mosaic of tufts (lobes round the axis that wind slowly up it: the slight twist) and a tip bent off the axis. f = flameOf(rng, { tufts, bulge, ell, tipBend, twist }, Hm) (Hm the envelope height, m). flameLump(f, th, t) -1..1, the tuft field: > 0 the sunlit flame of a tuft, < 0 the creases between them (th the angle round the axis, t the height share) flameAxis(f, t) [dx, dz] (m), where the axis has moved at height share t (the bent tip and a small wander) flameK(f, th, t) the radius factor at (th, t): bulges x ellipse x tufts
export function flameOf(rng, o = {}, Hm = 17) {
  const r = () => rng(), tufts = o.tufts ?? 1, waves = [[4, 2.8, 0.5], [6, 1.8, 0.32], [9, 1.1, 0.2]].map(([m, h, a]) => ({ m, v: Math.PI * Hm / h, a, p: r() * 6.283, q: r() * 6.283 }));
  return { tufts, waves, bulge: o.bulge ?? 0.07, bp: [r() * 6.283, r() * 6.283], ell: o.ell ?? 0.9, ellA: r() * Math.PI, tipBend: o.tipBend ?? 0.35, tipA: r() * 6.283, twist: (o.twist ?? 0.7) * (r() < 0.5 ? -1 : 1), wp: r() * 6.283, Hm };
}
/** how far a tuft stands out of the outline (and a crease sinks in), as a share of the radius, at tufts 1 */
export const FLAME_A = 0.3;
export const flameLump = (f, th, t) => { const a = th + f.twist * t; let s = 0; for (const w of f.waves) s += w.a * Math.cos(w.m * a + w.p) * Math.cos(w.v * t + w.q); return s; };
export const flameAxis = (f, t) => { const tb = Math.pow(Math.max(0, (t - 0.55) / 0.45), 2.2) * f.tipBend, wb = 0.05 * Math.sin(t * 9.4 + f.wp); const s = f.sway ? Math.pow(Math.max(0, t), 1.4) : 0; return s > 0 ? [Math.cos(f.tipA) * tb + wb + f.sway[0] * s, Math.sin(f.tipA) * tb + wb * 0.6 + f.sway[1] * s] : [Math.cos(f.tipA) * tb + wb, Math.sin(f.tipA) * tb + wb * 0.6]; };   /* f.sway [dx, dz] (m), the whole flame bowed by its history (lived.js); none, the axis as it was */
export const flameK = (f, th, t) => {
  const bul = 1 + f.bulge * (0.65 * Math.cos(t * 17 + f.bp[0]) + 0.35 * Math.cos(t * 41 + f.bp[1])), a = th - f.ellA, ell = 1 / Math.sqrt(Math.cos(a) ** 2 + (Math.sin(a) / f.ell) ** 2);
  return bul * ell * (1 + FLAME_A * f.tufts * flameLump(f, th, t) * (1 - 0.6 * Math.max(0, t - 0.85) / 0.15));
};
/** where a point sits in a column envelope: its distance from the (bent) axis over the radius there; < 1 inside */
export function columnShare(e, x, y, z) {
  const t = ((y - e.c[1]) / e.ry + 1) / 2, R = columnR(e, t); if (R <= 0) return 2;
  let px = x - e.c[0], pz = z - e.c[2]; const f = e.flame;
  if (!f) return Math.hypot(px / e.rx, pz / e.rz) / Math.max(0.05, R);
  const ax = flameAxis(f, t); px -= ax[0]; pz -= ax[1];
  return Math.hypot(px / e.rx, pz / e.rz) / Math.max(0.05, R * flameK(f, Math.atan2(pz, px), t));
}
/** 'clouds': the crown is a union of lobes [x, y, z, r] (an old oak's masses of foliage at the ends of its limbs, sky between them); the distance to the nearest lobe in lobe radii (slightly flattened, they sit on the limbs) */
const lobeR = (e, x, y, z) => { let m = 1e9; for (const l of e.lobes) { const ux = (x - l[0]) / l[3], uy = (y - l[1]) / (l[3] * 0.78), uz = (z - l[2]) / l[3]; m = Math.min(m, ux * ux + uy * uy + uz * uz); } return Math.sqrt(m); };

export function colonize(skel, env, o, rng) {
  const { stems } = skel, D = o.D, dI = o.dI, dK = o.dK, trop = o.tropism ?? [0, 0, 0], level = o.level;
  const nodes = [], cell = dI, grid = new Map(), K = (i, j, k) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  const addNode = (p, stem, k, parent) => { nodes.push({ p, stem, k, parent, kids: 0, dir: [0, 0, 0], cnt: 0 }); const kk = K(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)); let l = grid.get(kk); if (!l) grid.set(kk, (l = [])); l.push(nodes.length - 1); return nodes.length - 1; };
  const crownBase = env.c[1] - env.ry * 1.05;
  for (const s of stems) { if (s.level < (o.fromLevel ?? 0)) continue; for (let k = 0; k < s.pts.length; k++) if (s.pts[k][1] > crownBase) addNode([s.pts[k][0], s.pts[k][1], s.pts[k][2]], s.id, k, -1); }
  if (!nodes.length) return { added: 0, iterations: 0, attractors: 0, chains: 0 };
  // attractors by rejection sampling inside the envelope (a shell bias moves them toward the surface, so branches reach out)
  const A = [], bias = o.shell ?? 0.6; let tries = 0;
  while (A.length < o.n && tries++ < o.n * 40) {
    const x = env.c[0] + (rng() * 2 - 1) * env.rx, y = env.c[1] + (rng() * 2 - 1) * env.ry, z = env.c[2] + (rng() * 2 - 1) * env.rz;
    if (!inside(env, x, y, z) || (env.cut != null && y < env.cut)) continue;
    const r = env.kind === 'clouds' ? lobeR(env, x, y, z) : env.kind === 'column' ? columnShare(env, x, y, z) :Math.hypot((x - env.c[0]) / env.rx, (y - env.c[1]) / env.ry, (z - env.c[2]) / env.rz); if (rng() > 0.3 + bias * r) continue;
    A.push({ p: [x, y, z], alive: true });
  }
  const near = (p, r, fn) => {
    const c = Math.ceil(r / cell), i0 = Math.floor(p[0] / cell), j0 = Math.floor(p[1] / cell), k0 = Math.floor(p[2] / cell);
    for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) for (let k = -c; k <= c; k++) { const l = grid.get(K(i0 + i, j0 + j, k0 + k)); if (l) for (const n of l) fn(n); }
  };
  const first = nodes.length; let it = 0, added = 0;
  for (; it < (o.maxIter ?? 60); it++) {
    for (const n of nodes) { n.dir[0] = n.dir[1] = n.dir[2] = 0; n.cnt = 0; }
    let any = false;
    for (const a of A) {
      if (!a.alive) continue; let best = -1, bd = dI * dI;
      near(a.p, dI, (ni) => { const q = nodes[ni].p, dx = a.p[0] - q[0], dy = a.p[1] - q[1], dz = a.p[2] - q[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < bd) { bd = d2; best = ni; } });
      if (best < 0) continue; const nd = nodes[best], v = norm(sub(a.p, nd.p)); nd.dir[0] += v[0]; nd.dir[1] += v[1]; nd.dir[2] += v[2]; nd.cnt++; any = true;
    }
    if (!any) break;
    const grown = [];
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i]; if (!nd.cnt) continue;
      let dv = norm(nd.dir); dv = norm([dv[0] + trop[0], dv[1] + trop[1], dv[2] + trop[2]]); dv = norm([dv[0] + (rng() - 0.5) * 0.16, dv[1] + (rng() - 0.5) * 0.16, dv[2] + (rng() - 0.5) * 0.16]);
      grown.push([i, add(nd.p, mul(dv, D))]);
    }
    for (const [pi, p] of grown) { nodes[pi].kids++; addNode(p, -1, -1, pi); added++; }
    for (const a of A) { if (!a.alive) continue; let kill = false; near(a.p, dK, (ni) => { if (!kill) { const q = nodes[ni].p, dx = a.p[0] - q[0], dy = a.p[1] - q[1], dz = a.p[2] - q[2]; if (dx * dx + dy * dy + dz * dz < dK * dK) kill = true; } }); if (kill) a.alive = false; }
    if (nodes.length > (o.maxNodes ?? 4200)) break;
  }
  // chains: from every old node with new children, follow the child with the biggest subtree; the others start new chains (attached to the chain that passes their parent node)
  const kids = Array.from({ length: nodes.length }, () => []); for (let i = first; i < nodes.length; i++) kids[nodes[i].parent].push(i);
  const size = new Int32Array(nodes.length); for (let i = nodes.length - 1; i >= first; i--) { size[i] += 1; size[nodes[i].parent] += size[i]; }
  const ref = new Array(nodes.length); for (let i = 0; i < first; i++) ref[i] = [nodes[i].stem, nodes[i].k];
  const queue = []; for (let i = 0; i < first; i++) for (const c of kids[i]) queue.push([i, c]);
  let made = 0;
  for (let qi = 0; qi < queue.length; qi++) {
    const [pn, child] = queue[qi], [pStem, pK] = ref[pn], pts = [[nodes[pn].p[0], nodes[pn].p[1], nodes[pn].p[2], 0.004]], onChain = []; let cur = child;
    while (cur >= 0) {
      const q = nodes[cur].p; pts.push([q[0], q[1], q[2], 0.004]); onChain.push(cur); const ks = kids[cur]; if (!ks.length) break;
      ks.sort((a, b) => size[b] - size[a]); for (let j = 1; j < ks.length; j++) queue.push([cur, ks[j]]); cur = ks[0];
    }
    if (pts.length < 2) continue;
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < pts.length - 1; i++) for (let k = 0; k < 3; k++) pts[i][k] = pts[i][k] * 0.5 + (pts[i - 1][k] + pts[i + 1][k]) * 0.25;   // the steps of the growth do not show as a zig-zag
    const dirs = pts.map((_, i) => norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])));
    const id = stems.length; onChain.forEach((n, i) => { ref[n] = [id, i + 1]; });
    stems.push({ level, parent: stems[pStem], pstem: pStem, t: pK / Math.max(stems[pStem].pts.length - 1, 1), attachK: pK, pts, dirs, rights: dirs.map(() => [1, 0, 0]), len: pts.length * D, r0: 0.004, id, colonized: true }); made++;
  }
  return { added, iterations: it, attractors: A.length, chains: made };
}

/** Pipe model radii (Leonardo's rule: the cross-sections of the children add up to the parent's): r^n = sum of children's r^n, tips get rTip. The result is scaled so the root stem starts at rootR.
 *  Works on a skeleton that has colonized chains (stems carry `pstem` + `attachK`); older stems keep their Weber & Penn attachment (`parent`, `t`). */
export function pipeRadii(skel, rTip, n, rootR, fromLevel = 0) {
  const { stems } = skel, acc = stems.map((s) => new Float64Array(s.pts.length)), rootRad = new Float64Array(stems.length);
  for (let i = stems.length - 1; i >= 0; i--) {
    const s = stems[i], np = s.pts.length; let carry = 0;
    for (let k = np - 1; k >= 0; k--) {
      const sum = acc[i][k] + carry; let r = sum > 0 ? Math.pow(sum, 1 / n) : rTip; if (k === np - 1 && !acc[i][k]) r = rTip; r = Math.max(r, rTip);
      s.pts[k][3] = r; carry = Math.pow(r, n);
    }
    rootRad[i] = s.pts[0][3];
    if (s.parent) { const pi = s.colonized ? s.pstem : s.parent.id, pp = stems[pi], k = s.colonized ? s.attachK : Math.min(Math.round(s.t * (pp.pts.length - 1)), pp.pts.length - 1); acc[pi][Math.min(k, pp.pts.length - 1)] += Math.pow(rootRad[i], n); }
  }
  const root = stems[0].pts[0][3] || 1, f = rootR ? rootR / root : 1;           // rootR = 0: keep the radii the pipe model gives from the tip radius (the caller blends them with the scaffold's own taper)
  for (const s of stems) for (const q of s.pts) q[3] = Math.max(q[3] * f, 0.0012);
  void fromLevel;
}
