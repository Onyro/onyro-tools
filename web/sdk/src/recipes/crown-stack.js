// crown-stack.js: STACKED CROWNS, one system any crowned recipe calls. Pure functions, no three.js. The stack mode is a prototype (not wired); the split mode (growFromSplit, below) is wired: the hybrid trees' Second growth (hybrid/second-growth.js). Design and numbers: A crown is read here as the leaf-crown cards (botany/grove/leaf-crown.js: n, at, up, side, nrm, sz, o, rnd), the one crown form the tree engines already hand to the meshlet route. A stack makes tiers 1 to 3+: tier 0 is the recipe's own crown untouched; tier k is the same crown again, smaller by falloff^k about the crown's axis, raised so it overlaps the tier below by `blend` of that tier's height, turned by `twist` degrees, leaning by `lean`, with its own seed. Leaves keep their size (a smaller tier has FEWER cards, by its surface share, not smaller leaves). In the merge zone both tiers thin along a smooth ramp (the sum stays about one crown's density) so the join reads as one organism, never a seam. Tier numbers live in `tier`, the triangle target is the caller's one number: crownPlan on the stacked cards keeps it whatever the tier count, so a second tier does not double a level's cost. const S = stackCards(Q, { tiers: 2, falloff: 0.7, blend: 0.3, twist: 40, lean: 0.1, jitter: 0.12, seed: 3 }) -> { Q (cards + tier: Uint8Array), tiers: [{ k, scale, y0, y1, centre, radii, n }], handoff: [{ k, at, r }], envelope: { centre, radii, y0, y1 }, merged: the one far hull } STACK_DEFAULTS, STACK_SCHEMA the knobs, in the recipe contract's shape (playground sliders, planner, Add)
const hash = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };

export const STACK_SCHEMA = {
  mode:    { type: 'enum', default: 'stack', options: ['stack', 'split'], desc: 'stack: smaller crowns stood on top; split: a second crown grown from the trunk\'s first split through the first (growFromSplit)' },
  tiers:  { type: 'integer', default: 1, min: 1, max: 4, vary: 0, desc: 'how many crowns stand one on top of the other (1 = the recipe as it was)' },
  falloff: { type: 'number', default: 0.72, min: 0.4, max: 1, desc: 'each crown is this much of the one below (width and height)' },
  blend:   { type: 'number', default: 0.3, min: 0, max: 0.7, desc: 'how deep a crown sinks into the one below, as a share of that crown\'s height: the merge zone' },
  twist:   { type: 'number', default: 40, min: 0, max: 180, unit: 'deg', desc: 'each crown is turned this much from the one below' },
  lean:    { type: 'number', default: 0.1, min: 0, max: 0.4, desc: 'how far a crown wanders off the axis, as a share of the crown below\'s radius' },
  jitter:  { type: 'number', default: 0.12, min: 0, max: 0.4, desc: 'random variation of each crown\'s scale, twist and lean (varied, never chaotic)' },
  seed:    { type: 'integer', default: 1, min: 0, max: 9999, desc: 'the stack\'s own seed: same seed, same stack' },
};
export const STACK_DEFAULTS = Object.fromEntries(Object.entries(STACK_SCHEMA).map(([k, d]) => [k, d.default]));

/*
 * ---- MODE "split": "from the first split that the trunk does, you could start a second L system going out from there,
 * which basically creates those fronds as simple sweeps across the new L system, which is the pink L system"; "the tree remains exactly as it is. You just add an extra element in the middle of it, so
 * they overlap"; Tier 0 is still the recipe's own crown, untouched; tier 1 is not a scaled copy on top but its own branching system
 * rooted at the first fork, overlapping and intertwining with tier 0 and reaching past its outline. The stack's own knobs keep their meaning where they make sense: twist turns the second crown about
 * the trunk, lean tips its axis, jitter varies each leader, seed is its seed, blend is the merge zone (the second crown thins where it lies deep inside the first, so the overlap reads as one
 * organism); falloff has no meaning here (the reach knob says how big it is). The shared envelope (both crowns) is what crown-shade and the far impostor read.
 * growFromSplit(host, o) -> { branches: [{ id, parent, pts, lvl, tip, len, k, seed, drop }], tiers, handoff, envelope, merged }
 * host = { split: [x, y, z], hull: { centre, radii }, height }    the trunk's first fork and the host crown's hull (from its own points)
 * Pure: a recipe sweeps each branch with its own section (hybrid/second-growth.js sweeps them as coral fronds).
 */
export const SPLIT_SCHEMA = {
  leaders:  { type: 'integer', default: 10, min: 2, max: 28, desc: 'how many leaders start at the trunk\'s first split' },
  levels:   { type: 'integer', default: 3, min: 1, max: 5, desc: 'how many times the second crown branches' },
  branches: { type: 'number', default: 2.2, min: 1, max: 4, desc: 'how many branches each branch splits into (between whole numbers, some split once more)' },
  reach:    { type: 'number', default: 1.2, min: 0.6, max: 2, desc: 'how far it grows, against the first crown\'s outline (above 1: past it)' },
  sweep:    { type: 'number', default: 0.55, min: 0, max: 1, desc: 'how open its angles are: 0 a tight upright plume, 1 wide and level' },
  arc:      { type: 'number', default: 0.5, min: 0, max: 1, desc: 'how far each branch bows outward and over along its length' },
  droop:    { type: 'number', default: 0.3, min: 0, max: 1, desc: 'how far the outer branches sag at their ends' },
  curl:     { type: 'number', default: 0.15, min: -1, max: 1, desc: 'how far the branches swirl round the trunk as they grow' },
  radiate:  { type: 'number', default: 0, min: 0, max: 1, desc: 'how far the outer branches turn to point straight out from the middle of the crown, up at the top and out at the sides (a dome)' },
  ratio:    { type: 'number', default: 0.68, min: 0.4, max: 1.3, desc: 'how long a branch is against its parent: below 1 a tree, near 1 and past it long fronds at the ends' },
};
export const SPLIT_DEFAULTS = Object.fromEntries(Object.entries(SPLIT_SCHEMA).map(([k, d]) => [k, d.default]));
const DEGR = Math.PI / 180;
const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scl: (a, s) => [a[0] * s, a[1] * s, a[2] * s], norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };
const rotAx = (v, ax, a) => { const c = Math.cos(a), s = Math.sin(a), k = v3.dot(ax, v); return v3.add(v3.add(v3.scl(v, c), v3.scl(v3.cross(ax, v), s)), v3.scl(ax, k * (1 - c))); };
/** the distance from p along d to an ellipsoid (centre c, radii r); the far root when p is inside, the near one when outside, null when the ray misses */
function toEllipsoid(p, d, c, r) {
  const o = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]], q = [d[0] / r[0], d[1] / r[1], d[2] / r[2]];
  const A = v3.dot(q, q), B = 2 * v3.dot(o, q), C = v3.dot(o, o) - 1, D = B * B - 4 * A * C; if (D < 0) return null;
  const t1 = (-B + Math.sqrt(D)) / (2 * A); return t1 > 0 ? t1 : null;
}
/** the normalised ellipsoid distance of p (below 1: inside) */
const inside = (p, c, r) => Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]);

export function growFromSplit(host, o = {}) {
  const K = { ...STACK_DEFAULTS, ...SPLIT_DEFAULTS, ...o }, UP = [0, 1, 0], S0 = host.split, hc = host.hull.centre, hr = host.hull.radii.map((x) => Math.max(0.05, x));
  const seed = K.seed | 0, rnd = (a, b) => hash(a, seed * 7919 + b), jit = (a, b) => (rnd(a, b) - 0.5) * 2 * K.jitter;
  /* the reach envelope: the host hull grown by reach about its centre, its foot kept at the split (the second crown never grows down past its own root) */
  const er = hr.map((x) => x * K.reach), ec = [hc[0], Math.max(hc[1], S0[1] + er[1] * 0.55), hc[2]];
  const leanA = rnd(3, 5) * Math.PI * 2, axis = v3.norm([Math.cos(leanA) * K.lean, 1, Math.sin(leanA) * K.lean]);
  const L = Math.max(1, Math.round(K.levels)), ratio = Math.max(0.2, K.ratio), wsum = Array.from({ length: L }, (_, l) => Math.pow(ratio, l)).reduce((a, b) => a + b, 0);
  const th0 = (5 + 30 * K.sweep) * DEGR, th1 = (30 + 70 * K.sweep) * DEGR, kidA = (14 + 36 * K.sweep) * DEGR, SEG = 12, out = [];
  /* radiate points the outer branches out from a centre low in the crown (a third of the way from the split to the crown's top), so the crown rounds as a dome */
  let id = 0; const rcY = S0[1] + 0.3 * (hc[1] + hr[1] - S0[1]);
  const grow = (p, d, len, lvl, path, parent = -1) => {
    const me = id++, pts = [p]; let q = p, dd = d;
    for (let s = 1; s <= SEG; s++) {
      const u = s / SEG, rad0 = [q[0] - hc[0], 0, q[2] - hc[2]], rl = Math.hypot(rad0[0], rad0[2]), rad = rl > 1e-4 ? [rad0[0] / rl, 0, rad0[2] / rl] : v3.norm([dd[0], 0, dd[2]].map((x) => x + 1e-6));
      const swirl = v3.cross(UP, rad), deep = (lvl + u) / L;
      const r3 = v3.norm([q[0] - hc[0] + 1e-6, q[1] - rcY, q[2] - hc[2]]);
      dd = v3.norm(v3.add(dd, v3.add(v3.add(v3.add(v3.scl(rad, K.arc * 1.1 / SEG), v3.scl(UP, -K.droop * 1.8 * deep * deep / SEG)), v3.scl(swirl, K.curl * 0.6 / SEG)), v3.scl(r3, (K.radiate ?? 0) * 1.6 * deep / SEG))));
      q = v3.add(q, v3.scl(dd, len / SEG)); pts.push(q);
    }
    const tip = lvl >= L - 1, row = { id: me, parent, pts, lvl, tip, len, k: rnd(me, 11), seed: rnd(me, 13), path, end: dd };
    out.push(row); if (tip) return;
    const n = Math.max(1, Math.floor(K.branches + rnd(me, 17))), ax0 = v3.norm(v3.cross(dd, Math.abs(dd[1]) > 0.95 ? [1, 0, 0] : UP)), ph = rnd(me, 19) * Math.PI * 2;
    for (let c = 0; c < n; c++) {
      const around = ph + (c / n) * Math.PI * 2, ax = rotAx(ax0, dd, around), a = kidA * (n === 1 ? 0.4 : 1) * (1 + 0.3 * jit(me * 7 + c, 23));
      const radE = v3.norm([q[0] - hc[0] + 1e-6, 0, q[2] - hc[2]]), cd = v3.norm(v3.add(rotAx(dd, ax, a), v3.scl(radE, 0.25 * K.sweep)));
      grow(q, cd, len * ratio * (1 + 0.2 * jit(me * 7 + c, 29)), lvl + 1, path, me);
    }
  };
  const N = Math.max(1, Math.round(K.leaders)), turn = K.twist * DEGR;
  for (let i = 0; i < N; i++) {
    const qn = (i * 0.6180339887 + seed * 0.1309) % 1, az = i * 2.39996 + turn + jit(i, 31) * 0.5, th = th0 + (th1 - th0) * qn + jit(i, 37) * 0.15;
    const local = [Math.sin(th) * Math.cos(az), Math.cos(th), Math.sin(th) * Math.sin(az)], d = v3.norm(rotAx(local, v3.norm(v3.cross(UP, axis).map((x) => x + 1e-9)), Math.acos(Math.min(1, axis[1]))));
    const t = toEllipsoid(S0, d, ec, er) ?? Math.hypot(...er) * 0.6, Ltot = t * (1 + 0.25 * K.arc) * (1 + 0.12 * jit(i, 41));
    grow(S0, d, Ltot / wsum, 0, i);
  }
  /* the merge zone: a tip branch deep inside the first crown is kept with a chance that ramps from a quarter (deep) to all (at its outline and past it): the two crowns' sum stays near one */
  for (const b of out) { if (!b.tip || !(K.blend > 0)) { b.drop = false; continue; } const m = b.pts[b.pts.length >> 1], e = inside(m, hc, hr), keep = 1 - 0.75 * (1 - sm(1 - K.blend, 1, e)); b.drop = rnd(b.id, 43) >= keep; }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const b of out) if (!b.drop) for (const p of b.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const gC = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], gR = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
  const U0 = [Math.min(x0, hc[0] - hr[0]), Math.min(y0, hc[1] - hr[1]), Math.min(z0, hc[2] - hr[2])], U1 = [Math.max(x1, hc[0] + hr[0]), Math.max(y1, hc[1] + hr[1]), Math.max(z1, hc[2] + hr[2])];
  const env = { centre: U0.map((a, i) => (a + U1[i]) / 2), radii: U0.map((a, i) => (U1[i] - a) / 2), y0: U0[1], y1: U1[1] };
  const tiers = [{ k: 0, scale: 1, y0: hc[1] - hr[1], y1: hc[1] + hr[1], centre: hc, radii: hr, n: 0 }, { k: 1, mode: 'split', scale: K.reach, y0, y1, centre: gC, radii: gR, n: out.filter((b) => !b.drop).length }];
  return { branches: out, tiers, handoff: [{ k: 1, at: S0.slice(), r: 0 }], envelope: env, merged: { centre: env.centre, radii: env.radii, ellipsoids: tiers.map((t) => ({ centre: t.centre, radii: t.radii })) } };
}

/** the hull of a card set: its base and top, the axis (mean of the cards) and the radii at the widest */
export function hullOf(Q, sel = null) {
  let y0 = Infinity, y1 = -Infinity, sx = 0, sz = 0, n = 0;
  const pick = (i) => !sel || sel[i];
  for (let i = 0; i < Q.n; i++) if (pick(i)) { const y = Q.at[i * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; sx += Q.at[i * 3]; sz += Q.at[i * 3 + 2]; n++; }
  if (!n) return { centre: [0, 0, 0], radii: [0, 0, 0], y0: 0, y1: 0, n: 0 };
  const cx = sx / n, cz = sz / n; let r = 0;
  for (let i = 0; i < Q.n; i++) if (pick(i)) r = Math.max(r, Math.hypot(Q.at[i * 3] - cx, Q.at[i * 3 + 2] - cz));
  return { centre: [cx, (y0 + y1) / 2, cz], radii: [r, (y1 - y0) / 2, r], y0, y1, n };
}

export function stackCards(Q, o = {}) {
  const K = { ...STACK_DEFAULTS, ...o }, T = Math.max(1, Math.round(K.tiers)), base = hullOf(Q);
  const cols = ['at', 'up', 'side', 'nrm', 'o'], maxN = Q.n * T;
  const out = { n: 0, at: new Float32Array(maxN * 3), up: new Float32Array(maxN * 3), side: new Float32Array(maxN * 3), nrm: new Float32Array(maxN * 3), o: new Float32Array(maxN * 3), sz: new Float32Array(maxN), rnd: new Float32Array(maxN), tier: new Uint8Array(maxN) };
  const tiers = [], handoff = [];
  let prev = { y0: base.y0, y1: base.y1, cx: base.centre[0], cz: base.centre[2], r: base.radii[0], s: 1 };
  const spans = [];
  for (let k = 0; k < T; k++) {
    const j = (a) => (hash(k * 131 + 7, K.seed * 17 + a) - 0.5) * 2 * K.jitter;
    const s = k === 0 ? 1 : Math.pow(K.falloff, k) * (1 + j(1)), H = (base.y1 - base.y0) * s;
    const yb = k === 0 ? base.y0 : prev.y1 - K.blend * (prev.y1 - prev.y0);
    const tw = k === 0 ? 0 : (K.twist * k + j(2) * 180) * Math.PI / 180, ca = Math.cos(tw), sa = Math.sin(tw);
    const la = hash(k * 977, K.seed + 5) * 6.2832, lr = k === 0 ? 0 : K.lean * prev.r * (0.5 + 0.5 * hash(k, K.seed + 9));
    const cx = base.centre[0] + (k === 0 ? 0 : (prev.cx - base.centre[0]) + Math.cos(la) * lr), cz = base.centre[2] + (k === 0 ? 0 : (prev.cz - base.centre[2]) + Math.sin(la) * lr);
    const keepShare = k === 0 ? 1 : Math.min(1, s * s);
    spans.push({ k, s, yb, y1: yb + H, cx, cz, tw });
    let count = 0;
    for (let c = 0; c < Q.n; c++) {
      const c3 = c * 3, u0 = (Q.at[c3 + 1] - base.y0) / (base.y1 - base.y0 || 1), y = yb + u0 * H;
      const r1 = k === 0 ? Q.rnd[c] : hash(c, k * 7919 + K.seed * 31 + 11);
      let keep = keepShare;
      if (k > 0) keep *= 0.25 + 0.75 * sm(0, K.blend * 1.0 + 1e-6, u0);
      if (k < T - 1) { const ybn = yb + H - K.blend * H; if (y > ybn) keep *= 1 - 0.75 * sm(ybn, yb + H, y); }
      if (r1 >= keep) continue;
      const d = out.n * 3, x = Q.at[c3] - base.centre[0], z = Q.at[c3 + 2] - base.centre[2];
      out.at[d] = cx + (x * ca - z * sa) * s; out.at[d + 1] = y; out.at[d + 2] = cz + (x * sa + z * ca) * s;
      for (const col of cols.slice(1)) { const a = Q[col][c3], b = Q[col][c3 + 2]; out[col][d] = a * ca - b * sa; out[col][d + 1] = Q[col][c3 + 1]; out[col][d + 2] = a * sa + b * ca; }
      out.sz[out.n] = Q.sz[c];
      out.rnd[out.n] = r1; out.tier[out.n] = k; out.n++; count++;
    }
    const sp = spans[k]; prev = { y0: sp.yb, y1: sp.y1, cx, cz, r: base.radii[0] * s, s };
    if (k > 0) handoff.push({ k, at: [cx, yb, cz], r: base.radii[0] * s * 0.12 });
    tiers.push({ k, scale: s, y0: yb, y1: yb + H, centre: [cx, yb + H / 2, cz], radii: [base.radii[0] * s, H / 2, base.radii[2] * s], n: count });
  }
  const trim = (a, m) => a.slice(0, out.n * m);
  const R = { n: out.n, at: trim(out.at, 3), up: trim(out.up, 3), side: trim(out.side, 3), nrm: trim(out.nrm, 3), o: trim(out.o, 3), sz: trim(out.sz, 1), rnd: trim(out.rnd, 1), tier: trim(out.tier, 1) };
  const all = hullOf(R);
  return { Q: R, tiers, handoff, envelope: { centre: all.centre, radii: all.radii, y0: all.y0, y1: all.y1 }, merged: { centre: all.centre, radii: all.radii, ellipsoids: tiers.map((t) => ({ centre: t.centre, radii: t.radii })) } };
}
