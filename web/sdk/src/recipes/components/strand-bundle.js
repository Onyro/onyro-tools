// strand-bundle.js: THE STRAND BUNDLE. One shared block, built once: a spine and a count give strands that twist round it, each a ribbed tube whose radius is fitted to its neighbours so two strands touch and never cross; where two strands touch they share a vertex (a weld), so the bundle is one solid rope. Three users today, one block: strandStemBag(skel, K, o) the branching stem of the two anemones (trunk and every branch a bundle; at every fork the strands divide between the children, each keeps at least two; new strands sprout in the gaps so a child is a full bundle again; the pipe law runs over the bundle's outer radius). Drop-in beside stemBag: branchStem() chooses. strandSurface(B, o) strands that follow any surface curve (the disc's FLOWING trunk: many thin ribbed stalks that run close at the waist and fan out under the disc) strandRing / strandFit / strandStrip / strandCap the low blocks The weld law: a strand's circle has radius a = min(wanted, share of the distance to each neighbour), the share keeping a_j + a_k <= the distance, so two circles never overlap; where a_j + a_k reaches the distance the contact vertex is made once and both strands use it.
import { branchKnobs, radii, branchCurves, builder, finishBuilder, stemBag, addFoot, V } from './tip-heads.js';

const { TAU, cl, sm, norm, cross, dot, sub, add, mul, lerp3, perpTo } = V;

/** a strand's ring: its vertices from the previous neighbour (k = 0) over the outer side to the next neighbour (k = mo + 1) and back over the inner side; hero 12 sides, mid 6 */
/** two strands whose gap is under this share of their distance are welded (a gap that thin could flip between two rings and cross; one shared vertex cannot) */
export const WELD_GAP = 0.12;
export const HOLD_GAP = 0.5;
export const STRAND_LAYOUT = [{ mo: 7, mi: 3 }, { mo: 3, mi: 1 }];
/** how many strands a stem has: the knob (4 to 6), at least twice the split count so every child can keep two */
export const strandCountOf = (K) => Math.max(cl(Math.round(K.strandCount ?? 5), 4, 6), 2 * Math.round(K.branchSplit ?? 2));
/** are the strands on for this knob set at this level: the hero level only; mid and far take the solid stem of the same outer radius (a plant that small shows a rope as a rod, and the mid budget stays what it was) */
export const strandsOn = (K, level = 0) => (K?.strandTrunk | 0) === 1 && (level | 0) === 0;
/* a leaf's twist law: the strands wind at full rate until 55 % of the way, then the rate eases to a half (the strands' lean eases, the bundle closes up and runs steadier into the head's foot; a tenth crossed two strands in a seed-sweep case); twistW is the rate, twistG the turns so far (0 to 1 at u = 1) */
export const twistW = (u) => 1 - 0.5 * sm((u - 0.55) / 0.45);
const TW_TAB = (() => { const n = 64, g = [0]; for (let i = 1; i <= n; i++) g.push(g[i - 1] + (twistW((i - 0.5) / n) / n)); return g; })(), TW_NORM = TW_TAB[64];
export const twistG = (u) => { const x = cl(u, 0, 1) * 64, i = Math.min(63, Math.floor(x)); return (TW_TAB[i] + (TW_TAB[i + 1] - TW_TAB[i]) * (x - i)) / TW_NORM; };

/** a plain mesh being made (for users that are not a stem): vertices with a place t, triangles */
export function plainBuilder() {
  const pos = [], tt = [], idx = [];
  return { pos, idx, tt, v(p, t) { pos.push(p[0], p[1], p[2]); tt.push(t); return pos.length / 3 - 1; }, at: (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]] };
}

/**
 * the radii that make the strands fit: a0[j] is the wanted radius (0 = no strand there); the distance is measured across the ring's plane (fr(j) = { side, up }), the circles being drawn in it; where two neighbours at distance dd would overlap, both shrink in proportion until they just touch.
 * -> { a, weld } weld[j] is true when strands j and j+1 touch (a_j + a_k reaches dd), so they share a vertex
 */
export function strandFit(cen, a0, fr, prev) {
  const n = cen.length, a = a0.slice(), dd = new Array(n).fill(0), weld = new Array(n).fill(false);
  for (let j = 0; j < n; j++) { const f = fr(j), d = sub(cen[(j + 1) % n], cen[j]); dd[j] = Math.hypot(dot(d, f.side), dot(d, f.up)); }
  for (let j = 0; j < n; j++) { const k = (j + 1) % n; if (a0[j] > 0 && a0[k] > 0 && a0[j] + a0[k] > dd[j]) { const sc = dd[j] / (a0[j] + a0[k]); a[j] = Math.min(a[j], a0[j] * sc); a[k] = Math.min(a[k], a0[k] * sc); } }
  for (let j = 0; j < n; j++) { const k = (j + 1) % n; weld[j] = a[j] > 0 && a[k] > 0 && ((a[j] + a[k] >= dd[j] * (1 - WELD_GAP) && a0[j] + a0[k] >= dd[j] * (1 - WELD_GAP)) || (!!prev && prev[j] && a[j] + a[k] >= dd[j] * (1 - HOLD_GAP))); }
  return { a, weld };
}

/**
 * one ring of the whole bundle. S: { cen: [p] every slot's centre (a slot with a = 0 is not there), a: [radius], weld: [bool] (j with j + 1), frames or side/up (a ring's plane: the frame turns counter-clockwise about the strand's
 * direction, and the neighbours lie so that the arc from the previous to the next one is the OUTER side), layout: { mo, mi }, carve(j, phi, phiNext, phiPrev) -> a radius multiplier (at most 1: ribs only cut in) }
 * -> { ids: [[M vertex ids] | null], M }
 */
export function strandRing(B, S, t, gen, id) {
  const n = S.cen.length, { mo, mi } = S.layout, M = 2 + mo + mi, ids = new Array(n).fill(null), wid = new Array(n).fill(-1), fr = (j) => (S.frames ? S.frames[j] : S);
  const contact = (j, k) => { const sc = (p, q, w) => { const f = fr(p), d = sub(S.cen[q], S.cen[p]), l = Math.hypot(dot(d, f.side), dot(d, f.up)) || 1; return add(S.cen[p], add(mul(f.side, (dot(d, f.side) / l) * w), mul(f.up, (dot(d, f.up) / l) * w))); };
    return lerp3(sc(j, k, S.a[j]), sc(k, j, S.a[k]), 0.5); };
  for (let j = 0; j < n; j++) if (S.weld[j]) { const k = (j + 1) % n; wid[j] = B.v(contact(j, k), t, gen, mo + 1, M, id); }
  for (let j = 0; j < n; j++) {
    if (!(S.a[j] > 0)) continue;
    const f = fr(j), nx = (j + 1) % n, pv = (j + n - 1) % n, ang = (q) => { const live = S.nom && !(S.a[q] > 0), d = live ? sub(S.nom[q], S.nom[j]) : sub(S.cen[q], S.cen[j]); return Math.atan2(dot(d, f.up), dot(d, f.side)); };
    const pa = ang(nx), pb = ang(pv); let out = (pa - pb) % TAU; if (out <= 0) out += TAU;
    const r = new Array(M);
    for (let k = 0; k < M; k++) {
      if (k === 0 && wid[pv] >= 0) { r[k] = wid[pv]; continue; }
      if (k === mo + 1 && wid[j] >= 0) { r[k] = wid[j]; continue; }
      const phi = k === 0 ? pb : k <= mo ? pb + out * (k / (mo + 1)) : k === mo + 1 ? pa : pa + (TAU - out) * ((k - mo - 1) / (mi + 1)), rr = S.a[j] * (S.carve ? S.carve(j, phi, pa, pb) : 1);
      r[k] = B.v(add(S.cen[j], add(mul(f.side, Math.cos(phi) * rr), mul(f.up, Math.sin(phi) * rr))), t, gen, k, M, id);
    }
    ids[j] = r;
  }
  return { ids, M };
}
/** the quads between one strand's two rings (the winding of a stem tube: the vertex order runs counter-clockwise about the direction of travel) */
export function strandStrip(B, A, C) { const M = A.length; for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; B.idx.push(A[k], A[k2], C[k], A[k2], C[k2], C[k]); } }
/** a fan closing a strand's end ring on a centre vertex (end: the ring faces the way the strand runs, start: it faces back) */
export function strandCap(B, ring, c, end) { const M = ring.length; for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; if (end) B.idx.push(ring[k], ring[k2], c); else B.idx.push(ring[k2], ring[k], c); } }

/** the ribs of a strand: cut into the circle only (the fn minus its peak), faded off the weld sides so a weld vertex stays on the touch point */
export function ribCarve(rib, rc, fade, refOf) {
  const mx = rib.fmax ?? 1, amp = rib.depth * 1.2 * fade;
  return (j, phi, pa, pb) => { const dA = Math.abs(Math.atan2(Math.sin(phi - pa), Math.cos(phi - pa))), dB = Math.abs(Math.atan2(Math.sin(phi - pb), Math.cos(phi - pb))), m = sm(Math.min(dA, dB) / 0.5); return Math.max(0.55, 1 + amp * m * (rib.fn(rc * (phi - refOf(j, pa, pb))) - mx)); };
}
const carveOf = (rib, level, t, rc, psiOf, fade) => (!rib || level > 0 ? null : ribCarve(rib, rc, fade, (j) => psiOf[j]));
export const ribPeak = (fn) => { let m = -1e9; for (let i = 0; i < 64; i++) m = Math.max(m, fn((i / 64) * TAU)); return m; };

/** which child gets which strand: the alive slots in turn are cut into runs, one a child, the run's centre nearest the child's direction (angles in the ring's frame); every child at least two when there are enough */
function partition(alive, psi, kids, side, up, outs) {
  const S = kids.length, A = alive.length, q = Math.floor(A / S), extra = A - q * S, beta = outs.map((o) => Math.atan2(dot(o, up), dot(o, side))), ord = kids.map((_, i) => i).sort((x, y) => beta[x] - beta[y]), ang = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const slots = alive.slice().sort((x, y) => ang(psi[x]) - ang(psi[y])); let best = null;
  for (let sh = 0; sh < S; sh++) for (let r0 = 0; r0 < A; r0++) {
    const sizes = ord.map((_, k) => q + ((k + sh) % S < extra ? 1 : 0)); let cost = 0, at = r0; const own = new Map();
    ord.forEach((ci, k) => { let cx = 0, cy = 0; for (let i = 0; i < sizes[k]; i++) { const sl = slots[(at + i) % A]; own.set(sl, kids[ci]); cx += Math.cos(psi[sl]); cy += Math.sin(psi[sl]); } at += sizes[k]; const d = ang(Math.atan2(cy, cx) - beta[ci]); cost += d * d; });
    if (!best || cost < best.cost) best = { cost, own };
  }
  return best.own;
}

/**
 * THE STRAND STEM. Like stemBag: o = { tipR, level (0 full, 1 mid), rib { count, depth, fn, twist } or null, fill } -> { bag, tris, branchOf, triOwner, forks: 0, strands, minShare }.
 * Every branch is a bundle of n strands around its centre curve (branchCurves, the same curves as the solid stem). The strands wind by `strandTwist` turns along a branch. At a fork the parent's strands are cut into runs, one a child
 * (the child's start ring IS the parent's end ring for those strands); the child's other slots stay empty until the siblings' bundles have cleared each other (bl + 1 rings), then new strands sprout there (a small tip growing to full
 * size in three rings) so every branch is a full bundle again. The bundle's outer radius follows the skeleton's pipe law exactly (radii()), so the stem is as thick as the solid one; the strands' own cross-section areas
 * add up to about half of it (the gaps between the circles), which is stated, not hidden (see the test).
 */
export function strandStemBag(skel, K0, o) {
  const K = branchKnobs(K0), level = o.level ?? 0, BR = skel.branches, ex0 = 2, ex = ex0 * Math.max(1, Math.ceil((TAU * Math.abs(K.strandTwist)) / (4 * ex0 * 0.4))), lay = STRAND_LAYOUT[Math.min(1, level)], n = strandCountOf(K), sg = Math.sin(Math.PI / n), tw = K.strandTwist, flare = K.strandFlare;
  if (!skel.tipR) { skel.tipR = o.tipR; radii(skel, K); }
  const CV = branchCurves(skel, level, ex), B = builder(o.fill, K.branchGens), rRef = BR[0].r0, own = [], state = [], rib = o.rib ? { ...o.rib, fmax: ribPeak(o.rib.fn) } : null;
  let minShare = n;
  for (const b of BR) {
    const id = b.id, { total, curve, tan } = CV[id], par = b.parent >= 0 ? BR[b.parent] : null, ps = par ? state[par.id] : null, kids = skel.kids[id], ti0 = B.idx.length;
    const rad = (t) => b.r0 + (b.r1 - b.r0) * t, bl = Math.min(total - 1, ex * 2), emerge = bl + 1, theta0 = ps ? ps.theta : 0, Th = (u) => theta0 + TAU * tw * (kids.length ? u : twistG(u));   /* a leaf's twist eases to nothing over its last stretch: the bundle draws together and runs straight into the head */
    let side, up; const T0 = tan[0];
    if (ps) { side = norm(sub(ps.side, mul(T0, dot(ps.side, T0)))); } else side = perpTo(T0);
    up = cross(T0, side);
    const inh = ps ? Array.from({ length: n }, (_, j) => ps.owner.get(j) === id) : new Array(n).fill(true);
    if (ps) minShare = Math.min(minShare, inh.filter(Boolean).length);
    const rc = rib ? cl(Math.round(rib.count / (n * 3)), 2, 4) : 0, rings = [], frames = [], leaf = !kids.length, sEnd = total; let pw = null;
    for (let s = 0; s <= total; s++) {
      const T = tan[s]; if (s > 0) { side = norm(cross(cross(T, side), T)); if (!Number.isFinite(side[0])) side = perpTo(T); up = cross(T, side); }
      frames[s] = { side, up }; if (s > sEnd) continue;
      const t = s / total, R = ps ? rad(t) * sm(s / Math.max(1, bl)) + ps.R * (1 - sm(s / Math.max(1, bl))) : rad(t), fl = !par ? flare * (1 - sm(t / 0.22)) : 0, dps = s >= bl ? ((TAU * Math.abs(tw)) / Math.max(1, total - bl)) : 0, ell = Math.hypot(...sub(curve[Math.min(total, s + 1)], curve[Math.max(0, s - 1)])) / (s > 0 && s < total ? 2 : 1), cosOf = (q) => 1 / Math.sqrt(1 + ((q * dps) / Math.max(1e-6, ell)) ** 2), rc = [0, 1, 2, 3].reduce((q) => R / (1 + sg * cosOf(q) ** 3), R / (1 + sg)), cosb = cosOf(rc), rho = rc * (1 + 1.8 * fl), acap = rc * sg;   /* a twisted strand is thinner by cosb^3 and its ring is wider by the same law (the ring radius rc and the lean cosb settle together, four passes), so the bundle's crown is exactly R at every ring (no swelling where the twist eases off) */
      const wI = ps ? sm(s / Math.max(1, bl)) : 1, psi = [], cen = [], a0 = [], nom = []; 
      const pl = ps && wI < 1 ? (() => { const Te = norm(lerp3(ps.axis, T, wI)), sd = norm(sub(side, mul(Te, dot(side, Te)))); return { side: sd, up: cross(Te, sd) }; })() : { side, up };
      for (let j = 0; j < n; j++) {
        
        psi.push((TAU * j) / n + Th(Math.max(0, (s - bl) / Math.max(1, total - bl)))); const dv = add(mul(side, Math.cos(psi[j])), mul(up, Math.sin(psi[j]))), ideal = add(curve[s], mul(dv, rho)); nom.push(ideal);
        const f = !ps || inh[j] ? 1 : s < emerge ? 0 : s === emerge ? 0.3 : s === emerge + 1 ? 0.6 : s === emerge + 2 ? 0.8 : s === emerge + 3 ? 0.92 : 1;
        cen.push(ps && inh[j] && wI < 1 ? lerp3(add(ps.cen[j], sub(curve[s], curve[0])), ideal, wI) : ideal); a0.push(acap * f * cosb * cosb * cosb);
      }
      let ids;
      if (ps && s === 0) { ids = Array.from({ length: n }, (_, j) => (inh[j] ? ps.ids[j] : null)); rings.push({ ids, cen, a: ps.a, psi }); continue; }
      const fit = strandFit(cen, a0, () => pl, pw), a = fit.a, weld = fit.weld;
      if (s === total && kids.length) { const A = []; for (let j = 0; j < n; j++) if (a[j] > 0) A.push(j); const own_ = partition(A, psi, kids, side, up, kids.map((c) => BR[c].out)); state[id] = { owner: own_ }; for (let j = 0; j < n; j++) { const k = (j + 1) % n; if (a[j] > 0 && a[k] > 0 && own_.get(j) !== own_.get(k)) { weld[j] = false; a[j] *= 0.96; a[k] *= 0.96; } } }
      const fade = sm((t - 0.1) / 0.2) * sm((1 - t) / 0.15), r = strandRing(B, { cen, nom, a, weld, side: pl.side, up: pl.up, layout: lay, carve: carveOf(rib, level, t, rc, psi, fade) }, t, b.gen, id);
      rings.push({ ids: r.ids, cen, a, psi }); pw = weld.slice();
    }
    for (let s = 1; s <= sEnd; s++) for (let j = 0; j < n; j++) {
      const A = rings[s - 1].ids[j], C = rings[s].ids[j];
      if (A && C) strandStrip(B, A, C); else if (!A && C) strandCap(B, C, B.v(rings[s].cen[j], s / total, b.gen, 0, 1, id), false);
    }
    if (!par) for (let j = 0; j < n; j++) strandCap(B, rings[0].ids[j], B.v(rings[0].cen[j], 0, 0, 0, 1, id), false);
    const last = rings[sEnd];
    if (leaf) {
      for (let j = 0; j < n; j++) if (last.ids[j]) strandCap(B, last.ids[j], B.v(last.cen[j], sEnd / total, b.gen, 0, 1, id), true);
    }
    state[id] = { ...(state[id] ?? {}), ids: last.ids, cen: last.cen, a: last.a, psi: last.psi, theta: Th(1), R: rad(1), side, up, axis: tan[total] };   /* a branch with kids runs to total, so these are its end ring as before */
    for (let q = B.idx.length - ti0; q > 0; q -= 3) own.push(id);
  }
  const r = finishBuilder(B, own, 0);
  return { ...r, strands: n, minShare };
}

/* where the strands stand on every leaf tip, without building the stem: leaf branch id -> { side, up, theta } of its end ring (the stem's own parallel-transport frame and the twist so far); strand j is at theta + TAU j / n in (side, up). The heads turn to it (alignPlaces) so a flute stands on a strand at every level of detail. */
export function strandTipFrames(skel, K0) {
  const K = branchKnobs(K0), BR = skel.branches, ex0 = 2, ex = ex0 * Math.max(1, Math.ceil((TAU * Math.abs(K.strandTwist)) / (4 * ex0 * 0.4))), CV = branchCurves(skel, 0, ex), st = [], out = new Map();
  for (const b of BR) {
    const { total, tan } = CV[b.id], ps = b.parent >= 0 ? st[b.parent] : null, T0 = tan[0]; let side = ps ? norm(sub(ps.side, mul(T0, dot(ps.side, T0)))) : perpTo(T0);
    for (let s = 1; s <= total; s++) { side = norm(cross(cross(tan[s], side), tan[s])); if (!Number.isFinite(side[0])) side = perpTo(tan[s]); }
    const theta = (ps ? ps.theta : 0) + TAU * K.strandTwist; st[b.id] = { side, theta }; if (!skel.kids[b.id].length) out.set(b.id, { side, up: cross(tan[total], side), theta });
  }
  return out;
}
/**
 * the stem of a branched plant, solid or strands: o as stemBag's; the solid one gets the head's own foot (roots, skirt) added, the strands splay into theirs (strandFlare); head is the level's head (for the foot)
 */
export function branchStem(skel, K, o, head) {
  if (strandsOn(K, o.level ?? 0)) { const r = strandStemBag(skel, K, o); return { ...r, footTris: 0 }; }
  return addFoot(stemBag(skel, K, o), head, skel.branches[0].r0);
}

/**
 * STRANDS ON A SURFACE (the disc's flowing trunk). o: { n, steps (rings along the strands), layout, at(tau, j) -> { c: the strand's centre, hint: a direction across the strand (the azimuth), outward: the way out of the body },
 *   want(tau, chord) -> the wanted radius (chord is half the distance to a neighbour at that ring), t(tau) -> a place for the vertex, rib { fn, depth, fmax, count } (cut into every strand, the phase from the strand's own previous neighbour) or null, tipEnd: false to leave the far end open }
 * The ring's frame is cross(T, hint), so the frame's `up` points INTO the body and the outer arc is the long one. -> { rings, strands: n }
 */
export function strandSurface(B, o) {
  const n = o.n, rings = [];
  for (let s = 0; s <= o.steps; s++) {
    const tau = s / o.steps, h = 0.5 / o.steps, at = (j, x) => o.at(cl(x, 0, 1), j), cen = [], frames = [], bend = [];
    for (let j = 0; j < n; j++) {
      const P = at(j, tau), T = norm(sub(at(j, tau + h).c, at(j, tau - h).c)), side = norm(sub(P.hint, mul(T, dot(P.hint, T)))), up = cross(T, side);
      cen.push(P.c); frames.push({ side, up });
      const c0 = at(j, tau - 1 / o.steps).c, c1 = at(j, tau + 1 / o.steps).c, l0 = Math.hypot(...sub(P.c, c0)), l1 = Math.hypot(...sub(c1, P.c)), cs = dot(norm(sub(P.c, c0)), norm(sub(c1, P.c))), kap = Math.acos(cl(cs, -1, 1)) / Math.max(1e-6, (l0 + l1) / 2);
      bend.push(kap > 1e-4 ? 0.6 / kap : 1e9);
    }
    const half = cen.map((c, j) => 0.5 * Math.min(Math.hypot(...sub(cen[(j + 1) % n], c)), Math.hypot(...sub(cen[(j + n - 1) % n], c)))), a0 = half.map((hf, j) => Math.min(o.want(tau, hf), bend[j])), { a, weld } = strandFit(cen, a0, (j) => frames[j]);
    const r = strandRing(B, { cen, a, weld, frames, layout: o.layout, carve: o.rib ? ribCarve(o.rib, o.rib.count, sm(tau / 0.1) * sm((1 - tau) / 0.1), (j, pa, pb) => pb) : null }, o.t(tau), 0, 0);
    rings.push({ ids: r.ids, cen, a });
  }
  for (let s = 1; s <= o.steps; s++) for (let j = 0; j < n; j++) strandStrip(B, rings[s - 1].ids[j], rings[s].ids[j]);
  for (let j = 0; j < n; j++) { strandCap(B, rings[0].ids[j], B.v(rings[0].cen[j], o.t(0)), false); if (o.tipEnd !== false) strandCap(B, rings[o.steps].ids[j], B.v(rings[o.steps].cen[j], o.t(1)), true); }
  return { rings, strands: n };
}

/**
 * A TUBE ALONG A PATH (the veins under a cap, the strands of driftwood): centres pts[], radius rad[i], sides, parallel-transported rings, round caps (a cone a little beyond the end). t(i) is the vertex's place; B is a plainBuilder or a stem builder.
 * -> { first, last } the vertex counts it spanned (so a caller can mark them)
 */
export function tubePath(B, pts, rad, sides, t = () => 0, caps = [true, true]) {
  const n = pts.length, v0 = B.pos.length / 3, rings = []; let side = null;
  for (let i = 0; i < n; i++) {
    const T = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])); side = side ? norm(cross(cross(T, side), T)) : perpTo(T); if (!Number.isFinite(side[0])) side = perpTo(T);
    const up = cross(T, side), ids = []; for (let k = 0; k < sides; k++) { const a = (TAU * k) / sides; ids.push(B.v(add(pts[i], add(mul(side, Math.cos(a) * rad[i]), mul(up, Math.sin(a) * rad[i]))), t(i), 0, k, sides, 0)); }
    rings.push({ ids, T });
  }
  for (let i = 1; i < n; i++) strandStrip(B, rings[i - 1].ids, rings[i].ids);
  if (caps[0]) strandCap(B, rings[0].ids, B.v(sub(pts[0], mul(rings[0].T, rad[0] * 0.6)), t(0), 0, 0, 1, 0), false);
  if (caps[1]) strandCap(B, rings[n - 1].ids, B.v(add(pts[n - 1], mul(rings[n - 1].T, rad[n - 1] * 0.6)), t(n - 1), 0, 0, 1, 0), true);
  return { first: v0, last: B.pos.length / 3 };
}
