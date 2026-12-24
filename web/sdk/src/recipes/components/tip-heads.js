// tip-heads.js: COPY TO TIPS. One general system, not a one-off: any head recipe grows up a branching stem and carries a full head at the end of every branch. Two members use it today (disc-anemone.js, fluted-anemone.js); this is its mesh form. branchSkeleton(K, o) the L-system, pure JS: a trunk that splits into `branchSplit` branches, each again, `branchGens` times; every branch an arc (curl), every split a spread, lengths falling off. With o.tipR the pipe-model radii are known and each child starts beside its siblings (forkOffset) so no two tubes overlap; with o.shape the crown is stretched until no two heads meet (spreadTips: a head shrinks only when stretching cannot free it). tipPlacements(skel, K) one per tip: foot on the tip, up along the branch, yaw and scale (head-variation seed), 4x4 matrix. stemBag(skel, K, o) the stem: RIBBED tubes (the head's own column character: o.rib) joined by WELDED FORKS (forkSplit), in the head's own vertex attributes (o.fill). forkSplit(B,...) THE REUSABLE FORK BLOCK: the parent's end ring is cut into one arc a child; every child's start ring is its arc plus a shared saddle (spokes to a crotch point), the vertices SHARED with the parent and the neighbour, so a fork is one closed surface, never overlapping tubes. Radii by the pipe law r0^p = sum(r_c^p). headBag / decimateBag a head with its sprawling foot cropped (the foot kept as its own piece), and a vertex-clustered copy to a triangle target (the far-far head). mergeHeads / instanceHeads the one-geometry form (carpets, layers, Add: one cluster-ready mesh) and the instanced form (one geometry a level, N instances). The knobs are the same on every member (BRANCH_SCHEMA), off by default: branching 0 draws the head exactly as before (the members never touch their own build). F1 to F12: a head's level follows its screen size (headLevel, four levels), the instanced form never copies geometry, one stem mesh, no shader of its own.

const TAU = Math.PI * 2, cl = (x, a, b) => (x < a ? a : x > b ? b : x), sm = (x) => { const t = cl(x, 0, 1); return t * t * (3 - 2 * t); };
const rngOf = (seed) => { let a = (Math.imul(seed | 0, 2654435761) ^ 0x7f4a7c15) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rotAbout = (v, ax, an) => { const c = Math.cos(an), s = Math.sin(an), k = cross(ax, v), d = dot(ax, v) * (1 - c); return [v[0] * c + k[0] * s + ax[0] * d, v[1] * c + k[1] * s + ax[1] * d, v[2] * c + k[2] * s + ax[2] * d]; };
const perpTo = (d) => norm(Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0]));
/** the small vector kit, shared with strand-bundle.js */
export const V = { TAU, cl, sm, norm, cross, dot, sub, add, mul, lerp3, perpTo };

/* the knobs, the same on every member: part 'branch', canonical names (attrs/registry.js). group 'branching' is its own section in the playground bar; `branching` and `strandTrunk` are switches (toggle), and every other knob shows only while the switch above it is on (when) */
export const BRANCH_SCHEMA = {
  branching:       { toggle: true, type: 'integer', default: 0, min: 0, max: 1, step: 1, desc: 'grow it up a branching stem with a full head at the end of every branch (0 is the single head as before)', plain: 'branching', part: 'branch', group: 'branching', tier: 'essential', words: ['branching', 'many heads', 'multi-headed', 'single head'] },
  branchGens:      { when: { branching: 1 }, type: 'integer', default: 2, min: 1, max: 4, step: 1, desc: 'how many times the stem splits: 1 gives one split, 4 sixteen heads (at a split of two)', plain: 'generations', part: 'branch', group: 'branching', tier: 'essential', words: ['more generations', 'fewer generations'] },
  branchSplit:     { when: { branching: 1 }, type: 'integer', default: 2, min: 2, max: 4, step: 1, desc: 'how many branches each split makes', plain: 'split count', part: 'branch', group: 'branching', tier: 'more', words: ['more branches per split', 'fewer branches per split'] },
  branchFalloff:   { when: { branching: 1 }, type: 'number', default: 0.68, min: 0.4, max: 0.95, step: 0.01, desc: 'how much shorter each generation of branch is than the one below', plain: 'length falloff', part: 'branch', group: 'branching', tier: 'more', words: ['longer branches', 'shorter branches'] },
  branchSpread:    { when: { branching: 1 }, type: 'number', default: 34, min: 10, max: 70, step: 1, unit: 'deg', desc: 'how far a split opens the branches from the line of their parent', plain: 'spread angle', part: 'branch', group: 'branching', tier: 'more', words: ['wider spread', 'narrower spread'] },
  branchCurl:      { when: { branching: 1 }, type: 'number', default: 0.3, min: 0, max: 1, step: 0.01, desc: 'how much each branch arcs on its way (and reaches back toward the light)', plain: 'curl', part: 'branch', group: 'branching', tier: 'more', words: ['more curl', 'straighter branches'] },
  branchThick:     { when: { branching: 1 }, type: 'number', default: 0.5, min: 0, max: 1, step: 0.01, desc: 'how thick the stem is: it follows how many heads lie beyond it (the pipe model)', plain: 'stem thickness', part: 'branch', group: 'branching', tier: 'more', words: ['thicker stem', 'slender stem'] },
  branchHeadScale: { when: { branching: 1 }, type: 'number', default: 0.4, min: 0.15, max: 0.8, step: 0.01, desc: 'how big a head is at the end of a branch, as a share of the single head', plain: 'head scale', part: 'branch', group: 'branching', tier: 'essential', words: ['bigger heads', 'smaller heads'] },
  branchHeadFall:  { when: { branching: 1 }, type: 'number', default: 0.25, min: 0, max: 0.6, step: 0.01, desc: 'how much smaller the heads get with each generation of branching', plain: 'head scale falloff', label: 'Head falloff', part: 'branch', group: 'branching', tier: 'fine', words: ['heads shrink with depth'] },
  branchRagged:    { when: { branching: 1 }, type: 'number', default: 0.12, min: 0, max: 0.6, step: 0.01, desc: 'how many branches from the second generation on stop early, so some heads sit lower and larger', plain: 'ragged', part: 'branch', group: 'branching', tier: 'fine', words: ['more ragged', 'even'] },
  branchCluster:   { toggle: true, when: { branching: 1 }, type: 'integer', default: 0, min: 0, max: 1, step: 1, desc: 'carry a small cluster of alien anemone tentacles at every branch end instead of the head (): the cluster is scaled to its branch and has three detail levels', plain: 'cluster tips', label: 'Cluster tips', part: 'branch', group: 'branching', tier: 'essential', words: ['cluster tips', 'tentacle clusters', 'alien clusters', 'head tips'] },
  strandTrunk:     { toggle: true, when: { branching: 1 }, type: 'integer', default: 0, min: 0, max: 1, step: 1, desc: 'build the stem of 4 to 6 intertwined strands instead of one solid trunk (the strands divide between the branches at every fork)', plain: 'strand trunk', part: 'branch', group: 'branching', tier: 'essential', words: ['strands', 'intertwined', 'braided trunk', 'rope', 'solid trunk'] },
  strandCount:     { when: { branching: 1, strandTrunk: 1 }, type: 'integer', default: 5, min: 4, max: 6, step: 1, desc: 'how many strands make the stem (raised to twice the split count so every branch keeps two)', plain: 'strand count', part: 'branch', group: 'branching', tier: 'more', words: ['more strands', 'fewer strands'] },
  strandTwist:     { when: { branching: 1, strandTrunk: 1 }, type: 'number', default: 0.35, min: -0.8, max: 0.8, step: 0.01, desc: 'how many turns the strands wind round each other along a branch', plain: 'strand twist', part: 'branch', group: 'branching', tier: 'fine', words: ['tighter twist', 'straighter strands'] },
  strandFlare:     { when: { branching: 1, strandTrunk: 1 }, type: 'number', default: 0.5, min: 0, max: 1, step: 0.01, desc: 'how far the strands splay out at the foot into roots', plain: 'strand flare', part: 'branch', group: 'branching', tier: 'fine', words: ['splayed roots', 'tight foot'] },
  branchSeed:      { when: { branching: 1 }, type: 'integer', default: 1, min: 1, max: 99999, step: 1, desc: 'varies the heads (turn, size) without changing the stem', plain: 'head variation seed', label: 'Head seed', part: 'branch', group: 'branching', tier: 'fine' },
};
export const BRANCH_DEFAULTS = Object.fromEntries(Object.entries(BRANCH_SCHEMA).map(([k, d]) => [k, d.default]));
export const BRANCH_KEYS = Object.keys(BRANCH_SCHEMA);
export const MAX_TIPS = 64, TRUNK_SHARE = 0.45, SHRINK_MIN = 0.75;
/** is this knob set a branched plant */
export const isBranched = (K) => (K?.branching | 0) === 1;
/** the branch knobs of a knob set, clamped (the head knobs are the member's own) */
export function branchKnobs(K = {}) {
  const o = {};
  for (const [k, d] of Object.entries(BRANCH_SCHEMA)) { let v = +(K[k] ?? d.default); if (!Number.isFinite(v)) v = d.default; v = cl(v, d.min, d.max); o[k] = d.type === 'integer' ? Math.round(v) : v; }
  while (o.branchSplit ** o.branchGens > MAX_TIPS && o.branchGens > 1) o.branchGens--;
  return o;
}
/** a tip's head size before the variation seed and any shrink: the head scale, falling with depth */
export const nominalScale = (K, depth) => Math.max(0.06, K.branchHeadScale * Math.pow(1 - K.branchHeadFall, Math.max(0, depth - 1)));
/** the pipe law's power: 2 keeps the area (r0^2 = r1^2 + r2^2); the Thickness knob moves it (thicker keeps more) */
export const pipePower = (K) => 1.2 + 1.6 * cl(K.branchThick, 0, 1);
/** the radius of the thinnest stem end: under the smallest head's foot, so no tube is ever wider than the head it carries */
export const tipRadius = (footR, K, depthMax = 99) => 0.6 * footR * nominalScale(K, Math.min(depthMax, K.branchGens));

/**
 * THE L-SYSTEM. The trunk (generation 0) rises along +y; at its end it splits into `branchSplit` branches turned evenly round it (a golden-angle offset a generation), each leaning `branchSpread` degrees
 * away from its parent's heading, `branchFalloff` shorter, each an arc of `branchCurl`; they split again, `branchGens` times. From the second generation a share `branchRagged` stop early. An end that does
 * not split is a TIP. The stem seeds from the plant's own seed (K.seed), so the heads' variation seed never moves it.
 * o: { trunkLen (m), seed, footR + shape (the head's foot radius and its yaw-free cover: radii, fork offsets and the relaxing of the heads apart) }
 * -> { nodes, branches: [{ id, parent, gen, pts, tips, len, dir0, dir1, out, r0, r1 }], tips: [{ p, dir, depth, id, branch, shrink }], height, trunk, tipR }
 */
function growSkeleton(K0, o, lam, phi = 0) {
  const K = branchKnobs(K0), R = rngOf((o.seed ?? K0.seed ?? 1) * 7919 + 3), G = K.branchGens, S = K.branchSplit, spread = (K.branchSpread * Math.PI) / 180, trunk = o.trunkLen ?? 2.5;
  const nodes = [[0, 0, 0]], branches = [], tips = [], PTS = 5;
  const stack = [{ from: [0, 0, 0], dir: [0, 1, 0], len: trunk, gen: 0, parent: -1, out: null }];
  while (stack.length) {
    const b = stack.pop(), id = branches.length, step = b.len / (PTS - 1);
    nodes.push(b.from.slice()); const pts = [nodes.length - 1];
    if (id === 0) { nodes.pop(); pts[0] = 0; }
    const ax = norm(cross(b.dir, perpTo(b.dir))), turn = K.branchCurl * (0.55 + 0.45 * R()) * (b.gen === 0 ? 0.3 : 1) * 1.1;
    let d = b.dir, p = nodes[pts[0]];
    for (let s = 0; s < PTS - 1; s++) {
      d = norm(rotAbout(d, ax, turn / (PTS - 1)));
      if (b.gen > 0) d = norm([d[0] * 0.97, d[1] + 0.05 * K.branchCurl, d[2] * 0.97]);
      const dd = b.lead && s < 3 ? norm(lerp3(b.lead, d, [0.2, 0.55, 0.9][s])) : d;
      p = [p[0] + dd[0] * step, p[1] + dd[1] * step, p[2] + dd[2] * step]; nodes.push(p); pts.push(nodes.length - 1);
    }
    const br = { id, parent: b.parent, gen: b.gen, pts, tips: 0, len: b.len, dir0: b.dir, dir1: d, out: b.out, r0: 0, r1: 0 }; branches.push(br);
    const stop = b.gen >= G || (b.gen >= 2 && R() < K.branchRagged);
    if (stop) { tips.push({ p, dir: d, depth: b.gen, id: tips.length, branch: id, shrink: 1 }); continue; }
    const base = b.gen * 2.399963 + (R() - 0.5) * 0.5 + phi;
    for (let c = 0; c < S; c++) {
      const az = base + (c / S) * TAU, side = perpTo(d), s2 = cross(d, side), out = norm([side[0] * Math.cos(az) + s2[0] * Math.sin(az), side[1] * Math.cos(az) + s2[1] * Math.sin(az), side[2] * Math.cos(az) + s2[2] * Math.sin(az)]);
      const sp = spread * (0.85 + 0.3 * R()), cd = norm([d[0] * Math.cos(sp) + out[0] * Math.sin(sp), d[1] * Math.cos(sp) + out[1] * Math.sin(sp), d[2] * Math.cos(sp) + out[2] * Math.sin(sp)]);
      stack.push({ from: p, dir: cd, len: b.len * K.branchFalloff * (b.gen === 0 ? lam : 1) * (0.9 + 0.2 * R()), gen: b.gen + 1, parent: id, out, lead: d });
    }
  }
  const kids = branches.map(() => []); branches.forEach((b) => { if (b.parent >= 0) kids[b.parent].push(b.id); });
  for (let i = branches.length - 1; i >= 0; i--) branches[i].tips = kids[i].length ? kids[i].reduce((n, c) => n + branches[c].tips, 0) : 1;
  return { nodes, branches, tips, kids, height: 0, trunk, K, tipR: 0, lam };
}
/* a branch's end radius IS its head's foot radius (footR x the head's placed scale: depth and shrink, the same numbers tipPlacements uses; the head's size jitter is gone, a head's variation is its yaw and its seeds), so the stalk meets the branch with no step and no neck at any level; skel.leafR holds it per leaf branch */
export function setLeafRadii(skel, footR) {
  const K = skel.K; skel.leafR = new Map();
  for (const t of skel.tips) skel.leafR.set(t.branch, footR * Math.max(0.06, nominalScale(K, t.depth) * (t.shrink ?? 1)));
}
function finishSkel(skel, o) { const dMax = Math.max(...skel.tips.map((t) => t.depth)); skel.tipR = tipRadius(o.footR, skel.K, dMax); skel.footR = o.footR; setLeafRadii(skel, o.footR); radii(skel, skel.K); forkOffsets(skel); }
const SPREAD_CACHE = new Map();
/** the skeleton, built once for all three levels (the crown spread search is the slow part of an Add: about 0.4 s a level at split 4); the plan reads it and sets only values that do not depend on the level */
export function branchSkeleton(K0, o = {}) {
  const key = BRANCH_KEYS.map((k) => K0[k]).join(',') + '|' + (o.seed ?? K0.seed) + '|' + o.trunkLen + '|' + (o.footR ?? 0) + '|' + (o.shape ? JSON.stringify(o.shape) : '') + '|' + (o.tipR ?? ''); let v = SPREAD_CACHE.get(key);
  if (!v) { v = branchSkeletonRaw(K0, o); if (SPREAD_CACHE.size > 8) SPREAD_CACHE.delete(SPREAD_CACHE.keys().next().value); SPREAD_CACHE.set(key, v); }
  return v;
}
function branchSkeletonRaw(K0, o = {}) {
  let skel = growSkeleton(K0, o, 1);
  if (o.footR) { finishSkel(skel, o); if (o.shape) skel = spreadTips(K0, o, skel); setLeafRadii(skel, o.footR); radii(skel, skel.K); }   /* the spread was checked with every head at full size (the widest tubes); a shrunk head only makes its tube thinner, so the final radii follow the final scales */
  for (const t of skel.tips) skel.height = Math.max(skel.height, t.p[1]);
  return skel;
}
/** the pipe-model radii, children first: a branch's end radius is the power sum of its children's start radii (r0^p = sum r_c^p), a tip's is tipR; a branch starts 12 % thicker than it ends */
export function radii(skel, K) {
  const pp = pipePower(K), B = skel.branches;
  for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; b.r1 = skel.kids[i].length ? Math.pow(skel.kids[i].reduce((s, c) => s + Math.pow(B[c].r0, pp), 0), 1 / pp) : (skel.leafR?.get(i) ?? skel.tipR); b.r0 = b.r1 * 1.12; }
}
/** every child starts beside its siblings: its whole subtree moves out from the parent's end by the circumradius of the sibling circles (r_c / sin(pi / S), a hair more), so the tubes are tangent at the fork and never overlap */
function forkOffsets(skel) {
  const B = skel.branches, N = skel.nodes;
  for (const b of B) {
    if (b.parent < 0) continue;
    const S = skel.kids[b.parent].length, off = 1.04 * b.r0 / Math.sin(Math.PI / S), d = mul(b.out, off), stack = [b.id];
    while (stack.length) { const c = stack.pop(); for (const ni of B[c].pts) { const n = N[ni]; n[0] += d[0]; n[1] += d[1]; n[2] += d[2]; } for (const k of skel.kids[c]) stack.push(k); }
  }
}

/* ---------------------------------------------------------------- the heads relaxed apart */
/** a head's yaw-free cover: n spheres stacked on its axis, each as wide as the head is at that height (a bound, so heads whose covers do not meet never touch whatever their turn) */
export function shapeOf(bag, n = 5) {
  const P = bag.attrs.position.data; let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < P.length; i += 3) { y0 = Math.min(y0, P[i]); y1 = Math.max(y1, P[i]); }
  const h = Math.max(1e-6, y1 - y0), rho = new Float64Array(n); for (let i = 0; i < P.length; i += 3) { const k = Math.min(n - 1, Math.floor(((P[i + 1] - y0) / h) * n)); rho[k] = Math.max(rho[k], Math.hypot(P[i], P[i + 2])); }
  return Array.from(rho, (r, k) => ({ y: y0 + ((k + 0.5) * h) / n, r: Math.hypot(r, h / n / 2) }));
}
const segDist = (p, a, b) => { const ab = sub(b, a), t = cl(dot(sub(p, a), ab) / (dot(ab, ab) || 1), 0, 1), q = add(a, mul(ab, t)); return [Math.hypot(...sub(p, q)), sub(p, q)]; };
/** which tips' covers meet another tip's cover or another branch's tube (shr: each tip's shrink; gap: the room kept between) */
export function crowded(skel, K, shape, shr, gap = 0.04) {
  const T = skel.tips, B = skel.branches, N = skel.nodes, n = T.length, hit = new Array(n).fill(false), caps = [];
  for (const b of B) for (let k = 0; k < b.pts.length - 1; k++) caps.push({ a: N[b.pts[k]], b: N[b.pts[k + 1]], r: b.r0 * 1.2, own: b.id });
  const S = T.map((t, i) => { const s = nominalScale(K, t.depth) * 1.08 * shr[i]; return shape.map((q) => ({ c: [t.p[0] + t.dir[0] * q.y * s, t.p[1] + t.dir[1] * q.y * s, t.p[2] + t.dir[2] * q.y * s], r: q.r * s })); });
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { if (hit[i] && hit[j]) continue; for (const a of S[i]) for (const b of S[j]) if (Math.hypot(...sub(a.c, b.c)) < a.r + b.r + gap) { hit[i] = hit[j] = true; } }
  for (let i = 0; i < n; i++) { if (hit[i]) continue; for (const a of S[i]) for (const c of caps) if (c.own !== T[i].branch && segDist(a.c, c.a, c.b)[0] < a.r + c.r + gap) { hit[i] = true; break; } }
  /* the tubes keep apart too: any two branches that are not on one line of descent (siblings are tangent at their fork, so their first two segments are left out) mark the tips beyond them */
  const anc = B.map((b) => { const s = new Set(); for (let x = b.parent; x >= 0; x = B[x].parent) s.add(x); return s; }), tipsUnder = B.map(() => []);
  T.forEach((t, i) => { for (let x = t.branch; x >= 0; x = B[x].parent) tipsUnder[x].push(i); });
  for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) {
    if (anc[b].has(a) || anc[a].has(b)) continue; const sib = B[a].parent === B[b].parent, rr = (B[a].r0 + B[b].r0) * 1.2 + gap; let bad = false;
    for (let ka = 0; ka < B[a].pts.length - 1 && !bad; ka++) for (let kb = 0; kb < B[b].pts.length - 1; kb++) { if (sib && ka < 2 && kb < 2) continue; if (segSegDist(N[B[a].pts[ka]], N[B[a].pts[ka + 1]], N[B[b].pts[kb]], N[B[b].pts[kb + 1]]) < rr) { bad = true; break; } }
    if (bad) { for (const i of tipsUnder[a]) hit[i] = true; for (const i of tipsUnder[b]) hit[i] = true; }
  }
  return hit;
}
function segSegDist(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r); let s, t;
  if (a < 1e-12 && e < 1e-12) return Math.hypot(...r);
  if (a < 1e-12) { s = 0; t = cl(f / e, 0, 1); } else { const c = dot(d1, r); if (e < 1e-12) { t = 0; s = cl(-c / a, 0, 1); } else { const b = dot(d1, d2), den = a * e - b * b; s = den > 1e-12 ? cl((b * f - c * e) / den, 0, 1) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = cl(-c / a, 0, 1); } else if (t > 1) { t = 1; s = cl((b - c) / a, 0, 1); } } }
  return Math.hypot(...sub(add(p1, mul(d1, s)), add(p2, mul(d2, t))));
}
export const SPREAD_MAX = 3;
/**
 * THE SPREAD: the heads never meet. The branches (from the first split up) are stretched, the whole crown opening smoothly, until no head's cover meets another head or another branch, to at most SPREAD_MAX times;
 * a head shrinks (to SHRINK_MIN of its size, tip.shrink) only when stretching cannot free it. Pure and deterministic; the variation seed is not in it.
 */
function spreadTips(K0, o, s1) {
  const K = s1.K, n = s1.tips.length, ones = new Array(n).fill(1), free = (s, shr) => !crowded(s, K, o.shape, shr).some(Boolean);
  if (free(s1, ones)) { s1.lam = 1; return s1; }
  const make = (lam, phi) => { const s = growSkeleton(K0, o, lam, phi); finishSkel(s, o); s.lam = lam; s.phi = phi; return s; };
  /* 1 stretch alone, turning the crown about its axis (phi) when stretching cannot untangle two branches; 2 a few heads shrunk; 3 the nearest miss */
  const shrunk = (top) => { const shr = ones.slice(); for (let r = 0; r < 14; r++) { const hit = crowded(top, K, o.shape, shr); let any = false; hit.forEach((h, i) => { if (h && shr[i] > SHRINK_MIN) { shr[i] = Math.max(SHRINK_MIN, shr[i] * 0.94); any = true; } }); if (!any) break; } return shr; };
  for (const phi of SPREAD_PHI) {
    const top = make(SPREAD_MAX, phi); if (!free(top, ones)) continue;
    let lo = 1, hi = SPREAD_MAX, best = top; for (let it = 0; it < 7; it++) { const mid = (lo + hi) / 2, m = make(mid, phi); if (free(m, ones)) { hi = mid; best = m; } else lo = mid; } return best;
  }
  let first = null;
  for (const phi of SPREAD_PHI) { const top = make(SPREAD_MAX, phi), shr = shrunk(top); first ??= [top, shr]; if (free(top, shr)) { top.tips.forEach((t, i) => { t.shrink = shr[i]; }); return top; } }
  first[0].tips.forEach((t, i) => { t.shrink = first[1][i]; }); return first[0];
}
const SPREAD_PHI = [0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6];

/** the heads: how big a head stands at a plant level (its screen size is the plant's times its scale) and the level it takes: 0 full, 1 mid, 2 far, 3 far-far (a 100 to 300 triangle copy) */
export const PLANT_PX = [900, 250, 60], HEAD_PX = [420, 110, 40];
export const headLevel = (plantLevel, scale, count = 1) => { const px = PLANT_PX[cl(plantLevel | 0, 0, 2)] * scale * Math.min(1, Math.sqrt(8 / Math.max(1, count))); return px >= HEAD_PX[0] ? 0 : px >= HEAD_PX[1] ? 1 : px >= HEAD_PX[2] ? 2 : 3; };
/** the triangles a far-far head gets: about 1,800 for the whole plant's heads, 80 to 300 each */
export const tinyTarget = (heads) => cl(Math.round(1800 / Math.max(1, heads)), 80, 300);

/** one placement a tip (`nominal`: the size before the variation seed's few percent, after any shrink; the stem follows tipR, never the seed): foot on the tip, yaw and scale; matrix 16 floats column-major */
export function tipPlacements(skel, K0) {
  const K = branchKnobs(K0), R = rngOf(K.branchSeed * 104729 + 11), out = [];
  for (const t of skel.tips) {
    const yaw = R() * TAU, jit = (R(), 1), nominal = nominalScale(K, t.depth) * (t.shrink ?? 1), scale = Math.max(0.06, nominal * jit);
    out.push({ id: t.id, branch: t.branch, p: t.p, up: t.dir, yaw, scale, nominal, depth: t.depth, matrix: matrixOf(t.p, t.dir, yaw, scale, [0, 0, 0]) });
  }
  return out;
}
/** foot translation T(p) . R(up) . Ry(yaw) . S(scale) . T(-pivot), the rotation taking +y to `up` */
export function matrixOf(p, up, yaw, scale, pivot = [0, 0, 0]) {
  const u = norm(up), cy = Math.cos(yaw), sy = Math.sin(yaw);
  let ax = cross([0, 1, 0], u), s = Math.hypot(ax[0], ax[1], ax[2]); const c = u[1];
  let R3;
  if (s < 1e-6) { R3 = c > 0 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : [1, 0, 0, 0, -1, 0, 0, 0, -1]; }
  else { ax = [ax[0] / s, ax[1] / s, ax[2] / s]; const t = 1 - c, x = ax[0], y = ax[1], z = ax[2]; R3 = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; }
  const Y = [cy, 0, sy, 0, 1, 0, -sy, 0, cy], M = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i * 3 + j] = (R3[i * 3] * Y[j] + R3[i * 3 + 1] * Y[3 + j] + R3[i * 3 + 2] * Y[6 + j]) * scale;
  const q = [pivot[0], pivot[1], pivot[2]], tr = [p[0] - (M[0] * q[0] + M[1] * q[1] + M[2] * q[2]), p[1] - (M[3] * q[0] + M[4] * q[1] + M[5] * q[2]), p[2] - (M[6] * q[0] + M[7] * q[1] + M[8] * q[2])];
  return [M[0], M[3], M[6], 0, M[1], M[4], M[7], 0, M[2], M[5], M[8], 0, tr[0], tr[1], tr[2], 1];
}

/* ---------------------------------------------------------------- bags: a mesh as { n, attrs: { name: { w, data } }, idx } (position and normal among the attrs), whatever attributes the head has */
export const bagOf = (n, attrs, idx) => ({ n, attrs, idx: idx instanceof Uint32Array ? idx : Uint32Array.from(idx) });
/** keep the triangles whose first vertex's `partAttr` is not in `list` (or, with inside, is), compact the vertices */
export function cropBag(bag, partAttr, list, inside = false) {
  const pa = bag.attrs[partAttr].data, map = new Int32Array(bag.n).fill(-1), keep = []; let n = 0;
  for (let t = 0; t < bag.idx.length; t += 3) { const a = bag.idx[t]; if (list.includes(Math.round(pa[a])) !== inside) continue; keep.push(a, bag.idx[t + 1], bag.idx[t + 2]); }
  for (const v of keep) if (map[v] < 0) map[v] = n++;
  const attrs = {}; for (const [k, a] of Object.entries(bag.attrs)) { const d = new Float32Array(n * a.w); for (let v = 0; v < bag.n; v++) if (map[v] >= 0) for (let c = 0; c < a.w; c++) d[map[v] * a.w + c] = a.data[v * a.w + c]; attrs[k] = { w: a.w, data: d }; }
  return bagOf(n, attrs, keep.map((v) => map[v]));
}
/** the foot of a bag: the centre and mean radius of its lowest ring, and its height (the pivot and the pipe model's tip radius) */
export function footOf(bag) {
  const P = bag.attrs.position.data; let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < P.length; i += 3) { if (P[i] < y0) y0 = P[i]; if (P[i] > y1) y1 = P[i]; }
  const lim = y0 + Math.max(0.02, (y1 - y0) * 0.03); let cx = 0, cz = 0, k = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] <= lim) { cx += P[i]; cz += P[i + 2]; k++; }
  cx /= k || 1; cz /= k || 1; let r = 0; k = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] <= lim) { r += Math.hypot(P[i] - cx, P[i + 2] - cz); k++; }
  return { pivot: [cx, y0, cz], radius: r / (k || 1), height: y1 - y0 };
}
const shifted = (bag, p) => { const P = bag.attrs.position.data, out = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { out[i] = P[i] - p[0]; out[i + 1] = P[i + 1] - p[1]; out[i + 2] = P[i + 2] - p[2]; } return { ...bag, attrs: { ...bag.attrs, position: { w: 3, data: out } } }; };
/** a head's open base closed: every boundary loop whose vertices all lie below yMax (the cut of the dropped foot, the hollow of a column) is fanned to its own centre, the new vertex carrying the loop's first vertex's attributes and pointing down; the head is a closed solid at its base, so no open edge can show where it meets the stem */
export function capFoot(bag, yMax) {
  const P = bag.attrs.position.data, I = bag.idx, cnt = new Map(), first = new Map(), wid = new Int32Array(bag.n), wk = new Map(), tol = 1e-4; let nw = 0, key = (a, b) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);
  const lowV = new Uint8Array(bag.n); for (let v = 0; v < bag.n; v++) lowV[v] = P[v * 3 + 1] <= yMax ? 1 : 0;   /* only the base region can hold a loop to cap: welding and edge counting leave the rest of the head alone (a hero head has 100 k vertices) */
  for (let v = 0; v < bag.n; v++) { if (!lowV[v]) { wid[v] = -1 - v; continue; } const k = Math.round(P[v * 3] / tol) + ',' + Math.round(P[v * 3 + 1] / tol) + ',' + Math.round(P[v * 3 + 2] / tol); let q = wk.get(k); if (q === undefined) { q = nw++; wk.set(k, q); } wid[v] = q; }
  for (let t = 0; t < I.length; t += 3) { if (lowV[I[t]] + lowV[I[t + 1]] + lowV[I[t + 2]] < 2) continue; for (let q = 0; q < 3; q++) { const a = I[t + q], b = I[t + (q + 1) % 3]; if (!lowV[a] || !lowV[b] || wid[a] === wid[b]) continue; const kk = key(wid[a], wid[b]); cnt.set(kk, (cnt.get(kk) ?? 0) + 1); first.set(kk, [a, b]); } }
  const edges = []; for (const [kk, c] of cnt) if (c === 1) edges.push(first.get(kk)); if (!edges.length) return bag;
  const adj = new Map(); edges.forEach(([a, b], i) => { for (const v of [wid[a], wid[b]]) (adj.get(v) ?? adj.set(v, []).get(v)).push(i); });
  const seen = new Set(), loops = []; for (let i = 0; i < edges.length; i++) { if (seen.has(i)) continue; const st = [i], comp = []; seen.add(i); while (st.length) { const e = st.pop(); comp.push(e); for (const v of edges[e].map((x) => wid[x])) for (const e2 of adj.get(v)) if (!seen.has(e2)) { seen.add(e2); st.push(e2); } } loops.push(comp); }
  const low = loops.filter((c) => c.length >= 6 && c.every((e) => edges[e].every((v) => P[v * 3 + 1] <= yMax))); if (!low.length) return bag;
  const add = low.length, nv = bag.n + add, attrs = {}, idx = Array.from(I);
  for (const [name, at] of Object.entries(bag.attrs)) { const d = new Float32Array(nv * at.w); d.set(at.data); attrs[name] = { w: at.w, data: d }; }
  low.forEach((comp, li) => { const vs = new Map(); comp.forEach((e) => edges[e].forEach((v) => vs.set(wid[v], v))); let cx = 0, cy = 0, cz = 0; for (const v of vs.values()) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; } const m = vs.size, c = bag.n + li, v0 = vs.values().next().value;
    for (const [name, at] of Object.entries(attrs)) for (let q = 0; q < at.w; q++) at.data[c * at.w + q] = bag.attrs[name].data[v0 * at.w + q];
    attrs.position.data[c * 3] = cx / m; attrs.position.data[c * 3 + 1] = cy / m; attrs.position.data[c * 3 + 2] = cz / m; if (attrs.normal) { attrs.normal.data[c * 3] = 0; attrs.normal.data[c * 3 + 1] = -1; attrs.normal.data[c * 3 + 2] = 0; }
    for (const e of comp) { const [a, b] = edges[e]; idx.push(b, a, c); } });
  return bagOf(nv, attrs, idx);
}
/* The head's neck is the lowest place (4 to 16 % of its height) where its wall is steady (slope under 0.35); the ring radius there is the head's JOIN RADIUS (foot.radius), the one number the branch's end radius and the strand bundle are built from. Below the neck the head is squeezed to a straight column of that radius (vertical, like the bundle it sits on) and above it the wall eases from vertical into its own shape over twice the neck height; the flutes and roots fade in over the same stretch (the base ring is round, the flutes grow out of it), every vertex moved about the axis and the normals with it (the inverse transpose of the radial scale). The head is sunk 60 % of the neck height, so its rounded base lies inside the bundle: nothing of the head's own bottom shows. */
export function collarBag(hb, foot, ref = hb) {   /* ref: the head the collar is measured on (headBag's like) */
  const P = hb.attrs.position.data, M = ref.attrs.position.data, N = hb.attrs.normal?.data; let H = -Infinity; for (let i = 1; i < M.length; i += 3) H = Math.max(H, M[i]);
  const NB = 96, ymax = 0.4 * H, mx = new Float64Array(NB), sum = new Float64Array(NB), cnt = new Float64Array(NB), rho = new Float64Array(NB), bin = (y) => Math.floor((y / ymax) * (NB - 1));
  for (let i = 0; i < M.length; i += 3) { const k = bin(M[i + 1]); if (k >= 0 && k < NB) mx[k] = Math.max(mx[k], Math.hypot(M[i], M[i + 2])); }
  for (let i = 0; i < M.length; i += 3) { const k = bin(M[i + 1]), r = Math.hypot(M[i], M[i + 2]); if (k >= 0 && k < NB && r >= 0.7 * mx[k]) { sum[k] += r; cnt[k]++; } }
  let last = foot.radius; for (let k = 0; k < NB; k++) { rho[k] = cnt[k] ? sum[k] / cnt[k] : last; last = rho[k]; }
  for (let pass = 0; pass < 4; pass++) { const c = Float64Array.from(rho); for (let k = 0; k < NB; k++) rho[k] = (c[Math.max(0, k - 1)] + c[k] * 2 + c[Math.min(NB - 1, k + 1)]) / 4; }
  const rs = (y) => { const x = cl(y / ymax, 0, 1) * (NB - 1), k = Math.min(NB - 2, Math.floor(x)); return rho[k] + (rho[k + 1] - rho[k]) * (x - k); }, d = 0.01 * H, slope = (y) => (rs(y + d) - rs(Math.max(0, y - d))) / (y + d - Math.max(0, y - d));
  let yn = 0.04 * H, best = Infinity; for (let y = 0.04 * H; y <= 0.16 * H; y += 0.005 * H) { const sl = Math.abs(slope(y)); if (sl <= 0.35) { yn = y; best = -1; break; } if (sl < best) { best = sl; yn = y; } }
  { const ys = []; for (let q = 1; q < M.length; q += 3) if (M[q] <= 0.3 * H) ys.push(M[q]); ys.sort((p, q2) => p - q2); const rings = []; for (const y of ys) if (!rings.length || y - rings[rings.length - 1] > 0.004 * H) rings.push(y); if (rings.length > 2) yn = Math.max(yn, Math.min(0.3 * H, (rings[2] - rings[0]) * 1.02)); }   /* the vertical stretch reaches over the first two ring gaps of this level, so a coarse head has no tilted facet across the join */
  const rho0 = rs(yn), yE = Math.max(2 * yn, 0.08 * H), yTop = yn + yE, target = (y) => (y <= yn ? rho0 : y < yTop ? rho0 + (rs(y) - rho0) * sm((y - yn) / yE) : rs(y)), fy = (y) => target(y) / Math.max(1e-6, rs(y));
  const yFl = yTop + yE, alpha = (y) => (y <= 0.6 * yn ? 0 : y >= yFl ? 1 : sm((y - 0.6 * yn) / (yFl - 0.6 * yn))), sink = 0.6 * yn, out = new Float32Array(P.length), nn = N ? new Float32Array(N.length) : null, e = 0.002 * H;
  for (let i = 0; i < P.length; i += 3) {
    const y = P[i + 1], x = P[i], z = P[i + 2], r = Math.hypot(x, z), top = y >= yFl;
    let k = 1, ky = 0, q = 1;
    if (!top) { const rr = Math.max(1e-6, rs(y)); k = fy(y); ky = (fy(y + e) - fy(Math.max(0, y - e))) / (y + e - Math.max(0, y - e)); const rel = r / rr; q = rel >= 0.75 && rel <= 1.35 ? (1 + (rel - 1) * alpha(y)) / rel : 1; }
    out[i] = x * k * q; out[i + 1] = y - sink; out[i + 2] = z * k * q;
    if (N) { const nx = N[i], ny = N[i + 1], nz = N[i + 2], a2 = ky * x, b2 = ky * z, mx2 = nx / k, my = -(a2 * nx) / k + ny - (b2 * nz) / k, mz = nz / k, l = Math.hypot(mx2, my, mz) || 1; nn[i] = mx2 / l; nn[i + 1] = my / l; nn[i + 2] = mz / l; }
  }
  const moved = { ...hb, attrs: { ...hb.attrs, position: { w: 3, data: out }, ...(nn ? { normal: { w: 3, data: nn } } : {}) } };
  return { bag: capFoot(moved, yn - sink), radius: rho0, neck: yn, sink, top: yTop - sink, H };
}
/** the angle (radians, in the head's own xz plane, x toward z) of its first ridge: the phase of the radial profile of the vertices with y in [y0, y1] at harmonic F (F ridges round the column) */
export function ridgePhase(bag, F, y0, y1) {
  const P = bag.attrs.position.data; let m = 0, k = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] >= y0 && P[i + 1] <= y1) { m += Math.hypot(P[i], P[i + 2]); k++; } if (!k) return 0; m /= k; let c = 0, s = 0;
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] >= y0 && P[i + 1] <= y1) { const r = Math.hypot(P[i], P[i + 2]), a = Math.atan2(P[i + 2], P[i]); c += (r - m) * Math.cos(F * a); s += (r - m) * Math.sin(F * a); }
  return Math.atan2(s, c) / F;
}
/* the heads turned so a ridge of each stands on a strand: frames (a leaf's { side, up, theta }: strand j stands at theta + TAU j / n in (side, up) at the tip) and the head's ridge phase; yaw = phase - the strand's angle in the placement's own x and z */
export function alignPlaces(places, frames, phase) {
  return places.map((pl) => { const fr = frames.get(pl.branch); if (!fr) return pl; const m0 = matrixOf(pl.p, pl.up, 0, 1, [0, 0, 0]), d = add(mul(fr.side, Math.cos(fr.theta)), mul(fr.up, Math.sin(fr.theta))), al = Math.atan2(d[0] * m0[8] + d[1] * m0[9] + d[2] * m0[10], d[0] * m0[0] + d[1] * m0[1] + d[2] * m0[2]), yaw = phase - al;
    return { ...pl, yaw, matrix: matrixOf(pl.p, pl.up, yaw, pl.scale, [0, 0, 0]) }; });
}
/** a head as the branches carry it: the sprawling foot (o.partAttr, o.drop: roots, skirt) cropped off and kept as `foot`, moved so the head's join ring is the origin; { bag, foot: { pivot, radius (the join radius), baseRadius (the cropped foot's mean), height }, dropped, shape } */
export function headBag(raw, o = {}) {
  const bag = o.drop?.length ? cropBag(raw, o.partAttr, o.drop) : raw, like = o.like ? (o.drop?.length ? cropBag(o.like, o.partAttr, o.drop) : o.like) : bag, foot = footOf(like), sh = shifted(bag, foot.pivot), ls = o.like ? shifted(like, foot.pivot) : sh, cb = o.collar === false ? null : collarBag(sh, foot, ls), hb = cb ? cb.bag : sh,
    mb = o.like ? (cb ? collarBag(ls, foot).bag : ls) : hb;   /* like: All a stem reads off a head (join radius, ridges, reach, the room it needs) is measured on that one, so a new look of the crown never moves a branch */
  return { bag: hb, foot: { ...foot, pivot: [0, 0, 0], ...(cb && o.harmonic ? { phase: ridgePhase(mb, o.harmonic, cb.top, cb.top + 0.1 * cb.H), harmonic: o.harmonic, band: [cb.top, cb.top + 0.1 * cb.H] } : {}), baseRadius: foot.radius, ...(cb ? { ext: radialExtent(mb), rampFrom: cb.top } : {}), radius: cb ? cb.radius : foot.radius, height: foot.height - (cb ? cb.sink : 0) }, dropped: o.drop?.length ? shifted(cropBag(raw, o.partAttr, o.drop, true), foot.pivot) : null, shape: shapeOf(mb) };
}
/** a copy of a bag with its vertices clustered on a grid until it has about `target` triangles (the far-far head): positions averaged, the other attributes from the cluster's first vertex, normals averaged */
export function decimateBag(bag, target) {
  const P = bag.attrs.position.data, N = bag.attrs.normal.data; let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i + c]); hi[c] = Math.max(hi[c], P[i + c]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const cluster = (cell) => { const m = new Map(), id = new Int32Array(bag.n); for (let v = 0; v < bag.n; v++) { const k = Math.floor((P[v * 3] - lo[0]) / cell) + ',' + Math.floor((P[v * 3 + 1] - lo[1]) / cell) + ',' + Math.floor((P[v * 3 + 2] - lo[2]) / cell); let c = m.get(k); if (c === undefined) { c = m.size; m.set(k, c); } id[v] = c; } return { id, count: m.size }; };
  const trisAt = (cl_) => { let t = 0; for (let i = 0; i < bag.idx.length; i += 3) { const a = cl_.id[bag.idx[i]], b = cl_.id[bag.idx[i + 1]], c = cl_.id[bag.idx[i + 2]]; if (a !== b && b !== c && a !== c) t++; } return t; };
  let a = diag / 400, b = diag / 2, best = cluster(b);
  for (let it = 0; it < 18; it++) { const mid = Math.sqrt(a * b), c = cluster(mid), t = trisAt(c); if (t > target) a = mid; else { b = mid; best = c; } }
  const { id, count } = best, attrs = {}, first = new Int32Array(count).fill(-1), cnt = new Float64Array(count), sp = new Float64Array(count * 3), sn = new Float64Array(count * 3);
  for (let v = 0; v < bag.n; v++) { const c = id[v]; if (first[c] < 0) first[c] = v; cnt[c]++; for (let k = 0; k < 3; k++) { sp[c * 3 + k] += P[v * 3 + k]; sn[c * 3 + k] += N[v * 3 + k]; } }
  for (const [k, at] of Object.entries(bag.attrs)) { const d = new Float32Array(count * at.w); for (let c = 0; c < count; c++) { if (k === 'position') for (let q = 0; q < 3; q++) d[c * 3 + q] = sp[c * 3 + q] / cnt[c]; else if (k === 'normal') { const l = Math.hypot(sn[c * 3], sn[c * 3 + 1], sn[c * 3 + 2]) || 1; for (let q = 0; q < 3; q++) d[c * 3 + q] = sn[c * 3 + q] / l; } else for (let q = 0; q < at.w; q++) d[c * at.w + q] = at.data[first[c] * at.w + q]; } attrs[k] = { w: at.w, data: d }; }
  const idx = []; for (let i = 0; i < bag.idx.length; i += 3) { const x = id[bag.idx[i]], y = id[bag.idx[i + 1]], z = id[bag.idx[i + 2]]; if (x !== y && y !== z && x !== z) idx.push(x, y, z); }
  return bagOf(count, attrs, idx);
}
/** bags joined into one (they must carry the same attributes) */
export function joinBags(list) {
  const keys = Object.keys(list[0].attrs); let nv = 0, nt = 0; for (const b of list) { nv += b.n; nt += b.idx.length; }
  const attrs = {}; for (const k of keys) attrs[k] = { w: list[0].attrs[k].w, data: new Float32Array(nv * list[0].attrs[k].w) }; const idx = new Uint32Array(nt); let vo = 0, io = 0;
  for (const b of list) { for (const k of keys) attrs[k].data.set(b.attrs[k].data, vo * attrs[k].w); for (let i = 0; i < b.idx.length; i++) idx[io + i] = b.idx[i] + vo; vo += b.n; io += b.idx.length; }
  return bagOf(nv, attrs, idx);
}
/** a bag lifted by dy */
export function liftBag(bag, dy) { const P = Float32Array.from(bag.attrs.position.data); for (let i = 1; i < P.length; i += 3) P[i] += dy; return { ...bag, attrs: { ...bag.attrs, position: { w: 3, data: P } } }; }
/** a bag scaled about the origin */
/* a head built at another level, scaled about its foot so its foot radius is the hero head's: one stalk radius at every level, so a branch that meets it meets the same width whichever level draws it */
export function matchFoot(h, h0) {
  const f = h0.foot.radius / Math.max(1e-9, h.foot.radius), d = h.foot.phase !== undefined && h0.foot.phase !== undefined ? h0.foot.phase - h.foot.phase : 0, ext = h.foot.ext !== undefined && h0.foot.ext !== undefined ? h.foot.ext * f : 0, g = ext ? h0.foot.ext / ext : 1;   /* g: the lower levels' rim is wider or narrower than the hero's (their build differs): eased in from the collar so the join is untouched and the spread that was checked with the hero's shape holds at every level */
  if (Math.abs(f - 1) < 1e-4 && Math.abs(d) < 1e-4 && Math.abs(g - 1) < 0.02) return h;
  let bag = turnBag(scaleBag(h.bag, f), d); const fit = Math.abs(g - 1) >= 0.02; if (fit) bag = radialFit(bag, h.foot.rampFrom * f, g);
  return { ...h, bag, dropped: h.dropped ? scaleBag(h.dropped, f) : null, foot: { ...h.foot, radius: h0.foot.radius, ...(fit ? { ext: h0.foot.ext } : h.foot.ext !== undefined ? { ext: ext } : {}), ...(h.foot.rampFrom !== undefined ? { rampFrom: h.foot.rampFrom * f } : {}), ...(h.foot.phase !== undefined ? { phase: h0.foot.phase } : {}), ...(h.foot.band ? { band: h.foot.band.map((x) => x * f) } : {}) } };
}
/** the largest distance of a bag's vertices from the y axis */
export function radialExtent(bag) { const P = bag.attrs.position.data; let r = 0; for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i], P[i + 2])); return r; }
/** a bag's radius about the y axis scaled by g, eased in from height y0 (1 at y0, g from half way up to its top): positions and the radial part of the normals */
export function radialFit(bag, y0, g) {
  const P = bag.attrs.position.data, N = bag.attrs.normal?.data; let top = y0 + 1e-6; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]); const range = 0.5 * (top - y0), p2 = new Float32Array(P.length), n2 = N ? new Float32Array(N.length) : null;
  for (let i = 0; i < P.length; i += 3) { const t = Math.max(0, Math.min(1, (P[i + 1] - y0) / range)), sc = 1 + (g - 1) * t * t * (3 - 2 * t); p2[i] = P[i] * sc; p2[i + 1] = P[i + 1]; p2[i + 2] = P[i + 2] * sc; if (N) { const nx = N[i] / sc, nz = N[i + 2] / sc, l = Math.hypot(nx, N[i + 1], nz) || 1; n2[i] = nx / l; n2[i + 1] = N[i + 1] / l; n2[i + 2] = nz / l; } }
  return { ...bag, attrs: { ...bag.attrs, position: { w: 3, data: p2 }, ...(n2 ? { normal: { w: 3, data: n2 } } : {}) } };
}
/** a bag turned about its y axis by d radians (positions and normals; x toward z): the lower levels of a fluted head take the hero head's ridge phase, so a flute stands where it stood when the level changes */
export function turnBag(bag, d) {
  if (!d) return bag; const c = Math.cos(d), s = Math.sin(d), P = bag.attrs.position.data, N = bag.attrs.normal?.data, p2 = new Float32Array(P.length), n2 = N ? new Float32Array(N.length) : null;
  for (let i = 0; i < P.length; i += 3) { const a = Math.atan2(P[i + 2], P[i]) + d, r = Math.hypot(P[i], P[i + 2]); p2[i] = r * Math.cos(a); p2[i + 1] = P[i + 1]; p2[i + 2] = r * Math.sin(a); if (N) { const b = Math.atan2(N[i + 2], N[i]) + d, q = Math.hypot(N[i], N[i + 2]); n2[i] = q * Math.cos(b); n2[i + 1] = N[i + 1]; n2[i + 2] = q * Math.sin(b); } }
  void c; void s; return { ...bag, attrs: { ...bag.attrs, position: { w: 3, data: p2 }, ...(n2 ? { normal: { w: 3, data: n2 } } : {}) } };
}
export function scaleBag(bag, s) { const P = bag.attrs.position.data.map((v) => v * s); return { ...bag, attrs: { ...bag.attrs, position: { w: 3, data: P } } }; }

/* ---------------------------------------------------------------- the stem: ribbed tubes and welded forks */
/** the mesh being made: vertices with the head's attributes (fill), triangles, and which branch each vertex belongs to */
export function builder(fill, gens) {
  const pos = [], fills = [], br = [], idx = [];
  return { pos, fills, br, idx, fill, v(p, t, gen, j, sides, id) { pos.push(p[0], p[1], p[2]); fills.push(fill((gen + t) / (gens + 1), gen, j, sides, id)); br.push(id); return pos.length / 3 - 1; }, at: (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]] };
}
/*
 * THE WELDED FORK. The parent's end ring (vertex ids `ring`, round, centre F, frame side/up about the axis) is cut into one arc a child, each arc
 * running between the ring vertices nearest the bisectors of the children's directions. A child's start ring is its arc (the PARENT'S OWN vertices) plus a saddle: from the arc's far end a spoke to the crotch point C
 * (a little ahead of F along the axis), and from C a spoke back to the arc's near end. The spokes' vertices belong to both neighbours, so every fork is one closed surface; the children diverge after it.
 * kids: [{ out (unit, perpendicular to the axis), tag }]. -> per child, in the order given: { ids: ring vertex ids (counter-clockwise about the child), pos, tag }
 */
export function forkSplit(B, ring, F, axis, side, up, kids, rParent, gen, id) {
  const N = ring.length, S = kids.length, P = ring.map((i) => B.at(i)), ang = (p) => Math.atan2(dot(sub(p, F), up), dot(sub(p, F), side)), al = P.map(ang);
  const beta = kids.map((k) => Math.atan2(dot(k.out, up), dot(k.out, side))), ord = kids.map((_, i) => i).sort((a, b) => beta[a] - beta[b]), bnd = [];
  for (let k = 0; k < S; k++) { const a1 = beta[ord[k]], a0 = beta[ord[(k + S - 1) % S]] - (k === 0 ? TAU : 0), mid = (a0 + a1) / 2; let best = 0, bd = 1e9; for (let j = 0; j < N; j++) { let d = Math.abs(((al[j] - mid + Math.PI * 3) % TAU) - Math.PI); if (d < bd) { bd = d; best = j; } } bnd.push(best); }
  const C = add(F, mul(axis, 0.3 * rParent)), arcLen = (k) => ((bnd[(k + 1) % S] - bnd[k] + N) % N) || N, q = Math.max(0, Math.floor(0.25 * Math.min(...bnd.map((_, k) => arcLen(k))))), cId = B.v(C, 1, gen, 0, 1, id);
  const spoke = bnd.map((b) => { const ids = []; for (let i = 1; i <= q; i++) ids.push(B.v(lerp3(P[b], C, i / (q + 1)), 1, gen, i, q + 2, id)); return ids; });
  const out = new Array(S);
  for (let k = 0; k < S; k++) {
    const k1 = (k + 1) % S, ids = []; for (let j = 0, n = arcLen(k); j <= n; j++) ids.push(ring[(bnd[k] + j) % N]);
    for (const s of spoke[k1]) ids.push(s); ids.push(cId); for (let i = spoke[k].length - 1; i >= 0; i--) ids.push(spoke[k][i]);
    out[ord[k]] = { ids, pos: ids.map((i) => B.at(i)), tag: kids[ord[k]].tag };
  }
  return out;
}
/** every branch's centre curve for a level: a Catmull-Rom through its nodes (a Hermite first segment along the parent's end axis for a child, a Hermite end along the tip direction for a tip), the unit tangents, the set-back tip end.
 * Shared by stemBag (solid tubes) and strand-bundle.js (strands): one set of curves, never two. -> [{ pts, segs, total, curve, tan, tipDir, L0 }] by branch id */
export function branchCurves(skel, level = 0, exOver = 0) {
  const BR = skel.branches, ex = exOver || (level === 0 ? 2 : 1), stride = level >= 2 ? 2 : 1, out = [];
  for (const b of BR) {
    const id = b.id;
    const sel = b.pts.filter((_, i) => i % stride === 0 || i === b.pts.length - 1), pts = sel.map((i) => skel.nodes[i]), segs = pts.length - 1, total = segs * ex, curve = [];
    const tipDir = norm(sub(skel.nodes[b.pts[b.pts.length - 1]], skel.nodes[b.pts[b.pts.length - 2]])), par = b.parent >= 0 ? BR[b.parent] : null, L0 = Math.hypot(...sub(pts[1], pts[0])) || 1, pre = par ? sub(pts[0], mul(par.dir1, L0)) : pts[0];
    for (let s = 0; s <= total; s++) { const f = s / ex, i = Math.min(segs - 1, Math.floor(f)), t = f - i, a = pts[i], c = pts[i + 1], b0 = i > 0 ? pts[i - 1] : pre, b1 = pts[Math.min(segs, i + 2)];
      const herm = par && i === 0, hend = !skel.kids[id].length && i === segs - 1 && segs > 1, Ax = herm ? out[par.id].tan[out[par.id].total] : null, t2 = t * t, t3 = t2 * t, Ls = Math.hypot(...sub(c, a)), m = hend
        ? (u) => (2 * t3 - 3 * t2 + 1) * a[u] + (t3 - 2 * t2 + t) * 0.5 * (c[u] - b0[u]) + (-2 * t3 + 3 * t2) * c[u] + (t3 - t2) * tipDir[u] * Ls
        : herm
        ? (u) => (2 * t3 - 3 * t2 + 1) * a[u] + (t3 - 2 * t2 + t) * Ax[u] * L0 + (-2 * t3 + 3 * t2) * c[u] + (t3 - t2) * (segs > 1 ? 0.5 * (b1[u] - a[u]) : c[u] - a[u])
        : (u) => 0.5 * ((2 * a[u]) + (-b0[u] + c[u]) * t + (2 * b0[u] - 5 * a[u] + 4 * c[u] - b1[u]) * t2 + (-b0[u] + 3 * a[u] - 3 * c[u] + b1[u]) * t3);
      curve.push([m(0), m(1), m(2)]); }
    const tan = curve.map((_, s) => norm(sub(curve[Math.min(total, s + 1)], curve[Math.max(0, s - 1)])));
    if (!skel.kids[id].length) curve[total] = sub(curve[total], mul(tipDir, 0.1 * b.r1));
    out[id] = { pts, segs, total, curve, tan, tipDir, L0 };
  }
  return out;
}
/** the finished stem from a builder: normals from the triangles, the head's own attributes from the fills; own[] is the branch of each triangle */
export function finishBuilder(B, own, forks = 0) {
  /* fills: t runs 0 at the trunk's foot to 1 at the tips by generation and place along the branch */
  const nv = B.pos.length / 3, normals = new Float32Array(nv * 3), P = B.pos;
  for (let f = 0; f < B.idx.length; f += 3) { const i0 = B.idx[f] * 3, i1 = B.idx[f + 1] * 3, i2 = B.idx[f + 2] * 3, ux = P[i1] - P[i0], uy = P[i1 + 1] - P[i0 + 1], uz = P[i1 + 2] - P[i0 + 2], vx = P[i2] - P[i0], vy = P[i2 + 1] - P[i0 + 1], vz = P[i2 + 2] - P[i0 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const i of [i0, i1, i2]) { normals[i] += nx; normals[i + 1] += ny; normals[i + 2] += nz; } }
  for (let i = 0; i < normals.length; i += 3) { const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1; normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l; }
  const attrs = { position: { w: 3, data: Float32Array.from(P) }, normal: { w: 3, data: normals } };
  const names = Object.keys(B.fills[0] ?? {}); for (const k of names) { const w = B.fills[0][k].length ?? 1, d = new Float32Array(nv * w); for (let v = 0; v < nv; v++) { const x = B.fills[v][k]; for (let c = 0; c < w; c++) d[v * w + c] = x[c]; } attrs[k] = { w, data: d }; }
  return { bag: bagOf(nv, attrs, B.idx), tris: B.idx.length / 3, branchOf: Float32Array.from(B.br), triOwner: Float32Array.from(own), forks };
}
/**
 * o: { tipR (the stem's thinnest radius), level (0 full, 1 mid, 2 far), rib: { count, depth, fn(phase), twist } (the head's own column: ridges that follow the branch and thin with it) or null,
 *      fill(t, gen, j, sides, branchId) -> { attrName: [values] } }
 * -> { bag, tris, branchOf (a branch id a vertex), forks }
 */
export function stemBag(skel, K0, o) {
  const K = branchKnobs(K0), level = o.level ?? 0, BR = skel.branches, ex = level === 0 ? 2 : 1, stride = level >= 2 ? 2 : 1, share = [1, 0.5, 0][level] ?? 0, rib = o.rib && share > 0 ? o.rib : null;
  if (!skel.tipR) { skel.tipR = o.tipR; radii(skel, K); }
  const B = builder(o.fill, K.branchGens), rRef = BR[0].r0, ringOf = [], frames = [], CV = branchCurves(skel, level);
  let forks = 0;
  const N0 = rib ? cl(Math.round(rib.count * share) * 3, 12, level === 0 ? 96 : 48) : level === 2 ? 4 : level === 1 ? 6 : 8;
  const order = BR.map((b) => b.id);
  const own = [];
  for (const id of order) {
    const ti0 = B.idx.length;
    const b = BR[id], { pts, segs, total, curve, tan, tipDir } = CV[id], par = b.parent >= 0 ? BR[b.parent] : null;
    const rad = (t) => b.r0 + (b.r1 - b.r0) * t, nR = (M) => (rib ? Math.min(Math.floor(M / 3), Math.max(0, Math.round(rib.count * share * Math.pow(b.r0 / rRef, 0.7)))) : 0);
    let M, ring0 = null, psiPer = null, psi0 = 0, side, upv;
    if (par) {
      const pr = ringOf[par.id], kidsOf = skel.kids[par.id], descs = forkSplit(B, pr.ids, pr.centre, pr.axis, pr.side, pr.up, kidsOf.map((c) => ({ out: BR[c].out, tag: c })), par.r1, par.gen, par.id);
      if (!pr.descs) { pr.descs = descs; forks++; } ring0 = pr.descs.find((d) => d.tag === id); M = ring0.ids.length;
      const T0 = tan[0]; let sd = sub(pr.side, mul(T0, dot(pr.side, T0))); side = norm(sd); upv = cross(T0, side);
      let per = 0; const cum = [0]; for (let i = 1; i <= M; i++) { per += Math.hypot(...sub(ring0.pos[i % M], ring0.pos[i - 1])); cum.push(per); }
      const rel0 = sub(ring0.pos[0], pts[0]); psi0 = Math.atan2(dot(rel0, upv), dot(rel0, side)); psiPer = Array.from({ length: M }, (_, i) => psi0 + TAU * (cum[i] / per));
    } else { M = N0; side = perpTo(tan[0]); upv = cross(tan[0], side); }
    const nr = nR(M), bl = Math.min(total - 1, ex * 2), rings = [];
    for (let s = 0; s <= total; s++) {
      const T = tan[s]; if (s > 0) { side = norm(cross(cross(T, side), T)); if (!Number.isFinite(side[0])) side = perpTo(T); upv = cross(T, side); }
      const t = s / total, w = par ? sm(s / Math.max(1, bl)) : 1, u2 = par ? sm((s - bl) / Math.max(1, bl)) : 1, fade = sm((t - 0.1) / 0.2) * sm((1 - t) / 0.15) * (id === 0 ? 1 : 1), r = rad(t), ids = [];
      for (let j = 0; j < M; j++) {
        let p, vid;
        if (par && s === 0) { ids.push(ring0.ids[j]); continue; }
        const psi = par ? psiPer[j] + (psi0 + (TAU * j) / M - psiPer[j]) * u2 : (TAU * j) / M, rr = r * (1 + (nr ? rib.depth * fade * rib.fn(nr * psi + (rib.twist ?? 0) * t) : 0));
        const circ = add(curve[s], add(mul(side, Math.cos(psi) * rr), mul(upv, Math.sin(psi) * rr)));
        p = par && w < 1 ? lerp3(add(ring0.pos[j], sub(curve[s], curve[0])), circ, w) : circ;
        vid = B.v(p, t, b.gen, j, M, id); ids.push(vid);
      }
      rings.push(ids);
    }
    for (let s = 0; s < total; s++) for (let j = 0; j < M; j++) { const j2 = (j + 1) % M, a0 = rings[s][j], a1 = rings[s][j2], b0 = rings[s + 1][j], b1 = rings[s + 1][j2]; B.idx.push(a0, a1, b0, a1, b1, b0); }
    if (!par) { const c = B.v(curve[0], 0, 0, 0, 1, id); for (let j = 0; j < M; j++) B.idx.push(rings[0][(j + 1) % M], rings[0][j], c); }
    const last = rings[total], ec = curve[total];
    ringOf[id] = { ids: last, centre: ec, axis: tan[total], side, up: upv, descs: null };
    if (!skel.kids[id].length) { const c = B.v(ec, 1, b.gen, 0, 1, id); for (let j = 0; j < M; j++) B.idx.push(last[j], last[(j + 1) % M], c); }
    for (let q = B.idx.length - ti0; q > 0; q -= 3) own.push(id);
  }
  return finishBuilder(B, own, forks);
}

/* ---------------------------------------------------------------- the two forms */
/** a bag moved by a matrix (positions by the full matrix, normals by its rotation, renormalised) */
export function movedBag(bag, m) {
  const P = bag.attrs.position.data, N = bag.attrs.normal.data, p = new Float32Array(P.length), q = new Float32Array(N.length);
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; p[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; p[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; p[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    const a = N[i], b = N[i + 1], c = N[i + 2], nx = m[0] * a + m[4] * b + m[8] * c, ny = m[1] * a + m[5] * b + m[9] * c, nz = m[2] * a + m[6] * b + m[10] * c, l = Math.hypot(nx, ny, nz) || 1; q[i] = nx / l; q[i + 1] = ny / l; q[i + 2] = nz / l; }
  return { ...bag, attrs: { ...bag.attrs, position: { w: 3, data: p }, normal: { w: 3, data: q } } };
}
/** the one-geometry form: the stem (with its foot) and every head, each head at the level its size asks for (heads(level, count) -> a headBag (its .bag is placed)); one mesh for the carpet, the layer and Add */
export function mergeHeads(stem, places, plantLevel, heads) {
  const parts = [stem], used = {};
  for (const pl of places) { const lv = headLevel(plantLevel, pl.scale, places.length); used[lv] = (used[lv] ?? 0) + 1; parts.push(movedBag(heads(lv, places.length).bag, pl.matrix)); }
  const bag = joinBags(parts); return { bag, tris: bag.idx.length / 3, heads: places.length, levels: used };
}
/** the instanced form: the stem mesh and, a level, ONE InstancedMesh of the head's own geometry (never copied); headGeo(level) -> BufferGeometry. -> { group, stem, meshes, counts, dispose() } */
export function instanceHeads(THREE, stemGeo, places, plantLevel, headGeo, material, name = 'branched') {
  const group = new THREE.Group(), stem = new THREE.Mesh(stemGeo, material); stem.name = name + '-stem'; stem.castShadow = true; stem.receiveShadow = true; group.add(stem);
  const byLevel = [[], [], [], []]; for (const pl of places) byLevel[headLevel(plantLevel, pl.scale, places.length)].push(pl); const meshes = [], counts = [0, 0, 0, 0];
  byLevel.forEach((list, lv) => { if (!list.length) return; const im = new THREE.InstancedMesh(headGeo(lv), material, list.length); im.name = name + '-heads-' + lv; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
    list.forEach((pl, i) => { im.setMatrixAt(i, new THREE.Matrix4().fromArray(pl.matrix)); }); im.instanceMatrix.needsUpdate = true; group.add(im); meshes.push(im); counts[lv] = list.length; });
  return { group, stem, meshes, counts, dispose() { stemGeo.dispose(); for (const m of meshes) m.dispose(); group.removeFromParent(); } };
}
/** the stem with the head's own foot at its base (the roots of the disc, the skirt of the fluted): the cropped foot piece scaled to the trunk's radius and joined into the stem's one mesh */
export function addFoot(stem, head, trunkR) {
  if (!head.dropped) return { ...stem, footTris: 0 };
  let f = scaleBag(head.dropped, cl(trunkR / Math.max(1e-6, (head.foot.baseRadius ?? head.foot.radius)), 0.3, 2.5)); const P = f.attrs.position.data; let y0 = Infinity; for (let i = 1; i < P.length; i += 3) y0 = Math.min(y0, P[i]); if (y0 < -1e-6) f = liftBag(f, -y0);
  const bag = joinBags([stem.bag, f]);
  return { ...stem, bag, tris: bag.idx.length / 3, footTris: f.idx.length / 3 };
}
/** a bag as a three.js geometry (the attribute names are the head's own) */
export function bagGeometry(THREE, bag, userData = {}) {
  const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(bag.attrs)) g.setAttribute(k, new THREE.BufferAttribute(a.data, a.w)); g.setIndex(new THREE.BufferAttribute(bag.idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData = userData; return g;
}
const SKEL_CACHE = new Map();
/** the plant's skeleton and placements as a plan makes them (cached), for the height and reach a row quotes: o = { footR, shape } of the head */
function planFor(K, trunkBase, o) {
  const kk = BRANCH_KEYS.map((k) => K[k]).join(',') + '|' + K.seed + '|' + trunkBase + '|' + (o?.footR ?? 0) + '|' + (o?.shape?.length ?? 0); let v = SKEL_CACHE.get(kk);
  if (!v) { const skel = branchSkeleton(K, { trunkLen: trunkBase * TRUNK_SHARE, seed: K.seed, ...o }); v = { skel, places: tipPlacements(skel, K) }; if (SKEL_CACHE.size > 16) SKEL_CACHE.delete(SKEL_CACHE.keys().next().value); SKEL_CACHE.set(kk, v); }
  return v;
}
/** the height a plant stands, without building a mesh: the highest tip plus its head's own height along the branch (headH, m at scale 1) */
export function branchedHeight(K, headH, trunkBase = headH, o) {
  const { places } = planFor(K, trunkBase, o); let h = 0;
  for (const pl of places) h = Math.max(h, pl.p[1] + pl.up[1] * headH * pl.scale); return Math.max(h, headH * 0.5);
}
/** the widest reach of the plant over the ground (m, one side), for the crown share a carpet spaces by */
export function branchedReach(K, headR, trunkBase, o) {
  const { places } = planFor(K, trunkBase, o); let r = 0;
  for (const pl of places) r = Math.max(r, Math.hypot(pl.p[0], pl.p[2]) + headR * pl.scale); return r;
}
