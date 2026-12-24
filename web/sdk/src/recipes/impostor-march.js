// @part job: the mid band's impostor in depth: one baked view picked by chance per pixel, its depth ray-marched in a few fixed steps, the hit's own depth written
/*
 * impostor-march.js. After SmartImposter-WebGPU by SamG (MIT): the idea of
 * harness/src/techniques/tm_march.wgsl (march_frame, pick_frame), rewritten here in TSL and JS, no code taken.
 * A plant's impostor was a card: three or four baked views blended, one step of depth parallax, no depth of its own (grove/trees.js, impostors.js). Now each pixel of the card:
 * 1 PICKS ONE VIEW by chance from the three baked views around the eye's direction (the hemi-octahedral grid's triangle), with weights to the fourth power, so the views hand over
 * across pixels (a dither) instead of blending into a soft double picture;
 * 2 MARCHES that view's baked depth: the eye's ray in the view's frame space (atlas uv and height, both linear in the ray's length) clipped to the frame's box, STEPS + 1 samples, a
 * crossing into the SHELL behind the baked surface refined by REFINE halvings, then the texel's coverage decides: the march STOPS at its first crossing, a hit when the coverage there is
 * COVER or more, else a miss;
 * 3 WRITES THE HIT'S DEPTH, so plants cross each other and the ground as solid things do.
 * Every count is fixed: at most (STEPS + 1) + REFINE + 1 = 14 depth and coverage reads and two colour reads a pixel.
 * BIG CARDS (the same review: frag_depth turns early depth rejection off, and a card can fill the screen): a plant over MAXPX on screen takes the PLAIN read instead, one step of depth
 * parallax (2 reads), still in its own depth; the march runs only on cards up to MAXPX across, so its cost a card is bounded by MAXPX^2 pixels.
 * Frame space (SamG's): uv in [0, 1] across the view's square (side 2R), height h in [-1, 1] along the view's direction (toward the baking camera), S(t) = A + B t along the ray.
 * marchOn() the switch
 * MARCH                             { steps, refine, shell, cover, pow, maxPx }
 * JS reference (node tests):  pickFrame(gx, gy, n, xi) -> { f: [x, y], w: [w0, w1, w2], k }   frameBasis(d) -> { d, r, u }   frameSpace(o, v, C, R, basis) -> { A, B }
 * clipBox(A, B) -> [t0, t1] | null   marchRef({ A, B, t0, t1, height(u, v) -> h | null, cover(u, v) -> 0..1, big }) -> { hit, t, s, reads }
 * TSL (shaders):              marchNodes(TSL) -> { pickFrame(g, n, xi) -> vec2, frameSpace(o, v, C, R, d, r, u) -> { A, B }, clipBox(A, B) -> vec2 (t0, t1), march({ A, B, t0, t1, height, cover, big }) -> { hit, t, s }   big: a bool node, the plain read when true, dither(seed) }
 * height(uv) -> vec2(h, has): the baked height there (-1..1) and 1 where the texel holds a surface; cover(uv) -> the texel's coverage 0..1. Both are read with explicit level 0 (the
 * march runs in non-uniform control flow).
 */
export const MARCH = { steps: 8, refine: 4, shell: 0.4, cover: 0.35, pow: 4, maxPx: 300 };
/*
 * shell 0.4 of R: a sample every 2 / steps = 0.25 of R in height at most (the box clip keeps the height span under 2), under the shell, so no crossing is stepped over (SamG keeps a step
 * under 0.8 of the shell; ours is fixed and small, so the shell is thicker). cover 0.35: the old card lifted its blended alpha by 2.1 against a 0.5 test
 */

/** the switch, read when a material is built (a reload applies it: the old card's shader is never compiled beside the march) */
export function marchOn() {
  if (globalThis.__impMarch === false) return false;
  try { return new URLSearchParams(globalThis.location?.search ?? '').get('impmarch') !== '0'; } catch { return true; }
}

// ---- JS reference ---------------------------------------------------------------------------------------
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** the hemi-octahedral grid point of a direction (y up, clamped to the upper half), in frames: 0..n-1 on each axis */
export function gridOf(D, n) { const d = norm([D[0], Math.max(D[1], 0), D[2]]), s = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]), px = d[0] / s, pz = d[2] / s; return [((px + pz) * 0.5 + 0.5) * (n - 1), ((px - pz) * 0.5 + 0.5) * (n - 1)]; }
/** a frame's direction from its grid cell (f in 0..n-1) */
export function frameDir(fx, fy, n) { const ax = fx / (n - 1) * 2 - 1, ay = fy / (n - 1) * 2 - 1, px = (ax + ay) / 2, pz = (ax - ay) / 2; return norm([px, 1 - Math.abs(px) - Math.abs(pz), pz]); }
/** one of the three frames around grid point (gx, gy), chosen by xi (0..1) with the barycentric weights to the fourth power (SamG's pick_frame) */
export function pickFrame(gx, gy, n, xi) {
  const bx = Math.max(0, Math.min(Math.floor(gx), n - 2)), by = Math.max(0, Math.min(Math.floor(gy), n - 2)), fx = gx - bx, fy = gy - by, up = fx + fy >= 1;
  const c = up ? [[bx + 1, by + 1], [bx + 1, by], [bx, by + 1]] : [[bx, by], [bx + 1, by], [bx, by + 1]];
  let w = up ? [fx + fy - 1, 1 - fy, 1 - fx] : [1 - fx - fy, fx, fy]; w = w.map((x) => Math.max(0, x) ** MARCH.pow); const W = w[0] + w[1] + w[2] || 1; w = w.map((x) => x / W);
  const k = xi < w[0] ? 0 : xi < w[0] + w[1] ? 1 : 2; return { f: c[k], w, k, frames: c };
}
/** a frame's basis: d toward its camera, r and u across its picture (the bakes' own: r = Y x d, u = d x r; straight up takes r = x) */
export function frameBasis(d) { const r = Math.abs(d[1]) > 0.999 ? [1, 0, 0] : norm(cross([0, 1, 0], d)); return { d, r, u: cross(d, r) }; }
/** the ray o + v t (plant space; C the bound centre, R its radius) in a frame's space: S(t) = A + B t, uv 0..1 across 2R, h -1..1 along d */
export function frameSpace(o, v, C, R, { d, r, u }) { const q = sub(o, C), s = 0.5 / R; return { A: [dot(q, r) * s + 0.5, dot(q, u) * s + 0.5, dot(q, d) / R], B: [dot(v, r) * s, dot(v, u) * s, dot(v, d) / R] }; }
/** the ray's span inside the frame's box [0, 1]^2 x [-1, 1], from t >= 0; null when it misses */
export function clipBox(A, B) {
  const lo = [0, 0, -1], hi = [1, 1, 1]; let near = 0, far = Infinity;
  for (let k = 0; k < 3; k++) { const b = Math.abs(B[k]) < 1e-6 ? 1e-6 : B[k], ta = (lo[k] - A[k]) / b, tb = (hi[k] - A[k]) / b; near = Math.max(near, Math.min(ta, tb)); far = Math.min(far, Math.max(ta, tb)); }
  return near <= far ? [near, far] : null;
}
/** the march: height(u, v) -> the baked height or null (empty), cover(u, v) -> coverage; -> { hit, t, s: [u, v, h], reads } */
export function marchRef({ A, B, t0, t1, height, cover, steps = MARCH.steps, refine = MARCH.refine, shell = MARCH.shell, thr = MARCH.cover, big = false }) {
  let reads = 0; const at = (t) => [A[0] + B[0] * t, A[1] + B[1] * t, A[2] + B[2] * t];
  if (big) { const bz = Math.min(B[2], -1e-4), s0 = at(-A[2] / bz); reads++; const h = height(s0[0], s0[1]); if (h == null) return { hit: false, t: t1, s: at(t1), reads };   /* the plain read: one step of depth parallax */
    const t = (h - A[2]) / bz, s = at(t); reads++; return { hit: cover(s[0], s[1]) >= thr && s[0] >= 0 && s[0] <= 1 && s[1] >= 0 && s[1] <= 1, t, s, reads }; }
  const solid = (t) => { const s = at(t); reads++; const h = height(s[0], s[1]); if (h == null || !(s[0] >= 0 && s[0] <= 1 && s[1] >= 0 && s[1] <= 1)) return false; return s[2] <= h && s[2] >= h - shell; };
  const dt = (t1 - t0) / steps; let inside = false, tPrev = t0;
  for (let i = 0; i <= steps; i++) {
    const t = t0 + dt * i, sol = solid(t);
    if (inside || i === 0) { inside = sol; tPrev = t; continue; }
    if (sol) {
      let lo = tPrev, hi = t; for (let k = 0; k < refine; k++) { const mid = 0.5 * (lo + hi); if (solid(mid)) hi = mid; else lo = mid; }
      const s = at(hi); reads++; return { hit: cover(s[0], s[1]) >= thr, t: hi, s, reads };   /* the first crossing ends the march, hit or not */
    }
    tPrev = t;
  }
  return { hit: false, t: t1, s: at(t1), reads };
}

// ---- TSL ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------
/** the march as TSL nodes (one set a TSL module) */
export function marchNodes(TSL) {
  const { float, int, vec2, vec3, bool, floor, min, max, abs, select, dot, Loop, If, Break, hash, screenCoordinate } = TSL;
  /** vec2 frame cell of the view picked for this pixel (g: the grid point in frames, n: frames a side, xi: 0..1) */
  const pickFrame = (g, n, xi) => {
    const nm2 = float(n).sub(2), base = max(min(floor(g), vec2(nm2)), vec2(0)).toVar(), fr = g.sub(base).toVar(), up = fr.x.add(fr.y).greaterThanEqual(1);
    const c0 = select(up, base.add(1), base);
    let w = select(up, vec3(fr.x.add(fr.y).sub(1), float(1).sub(fr.y), float(1).sub(fr.x)), vec3(float(1).sub(fr.x).sub(fr.y), fr.x, fr.y)).max(0).toVar();
    w = w.mul(w); w = w.mul(w).toVar(); const W = max(w.x.add(w.y).add(w.z), float(1e-6)), w0 = w.x.div(W), w1 = w.y.div(W);
    return select(xi.lessThan(w0), c0, select(xi.lessThan(w0.add(w1)), base.add(vec2(1, 0)), base.add(vec2(0, 1)))).toVar();
  };
  /** the ray o + v t in the frame (d, r, u) of a bound centre C, radius R: S(t) = A + B t */
  const frameSpace = (o, v, C, R, d, r, u) => { const q = o.sub(C), s = float(0.5).div(R); return { A: vec3(dot(q, r).mul(s).add(0.5), dot(q, u).mul(s).add(0.5), dot(q, d).div(R)).toVar(), B: vec3(dot(v, r).mul(s), dot(v, u).mul(s), dot(v, d).div(R)).toVar() }; };
  /** (t0, t1) of the ray inside [0, 1]^2 x [-1, 1] from t >= 0; t0 > t1 when it misses. No branch: a near-zero slope is taken as 1e-6 of its sign-free size (inside: the span is unbounded; outside: empty) */
  const clipBox = (A, B) => {
    const b = select(abs(B).lessThan(vec3(1e-6)), vec3(1e-6), B), ta = vec3(0, 0, -1).sub(A).div(b), tb = vec3(1, 1, 1).sub(A).div(b), lo = min(ta, tb), hi = max(ta, tb);
    return vec2(max(max(lo.x, lo.y), max(lo.z, float(0))), min(min(hi.x, hi.y), hi.z)).toVar();
  };
  /** the march (STEPS + 1 samples, REFINE halvings at a crossing, the coverage test there): -> { hit (bool), t (the ray length at the hit), s (vec3 uv, h at the hit) } */
  const march = ({ A, B, t0, t1, height, cover, steps = MARCH.steps, refine = MARCH.refine, shell = MARCH.shell, thr = MARCH.cover, big = null }) => {
    const solid = (t) => { const s = A.add(B.mul(t)).toVar(), hh = height(s.xy), inF = s.x.greaterThanEqual(0).and(s.x.lessThanEqual(1)).and(s.y.greaterThanEqual(0)).and(s.y.lessThanEqual(1));
      return inF.and(hh.y.greaterThan(0.5)).and(s.z.lessThanEqual(hh.x)).and(s.z.greaterThanEqual(hh.x.sub(shell))); };
    const hit = bool(false).toVar(), tHit = float(t1).toVar();
    const plain = () => { const bz = min(B.z, float(-1e-4)), s0 = A.add(B.mul(A.z.negate().div(bz))).toVar(), hh = height(s0.xy), t = hh.x.sub(A.z).div(bz).toVar(), s1 = A.add(B.mul(t)).toVar();
      const inF = s1.x.greaterThanEqual(0).and(s1.x.lessThanEqual(1)).and(s1.y.greaterThanEqual(0)).and(s1.y.lessThanEqual(1));
      If(hh.y.greaterThan(0.5).and(inF), () => { hit.assign(cover(s1.xy).greaterThanEqual(thr)); tHit.assign(t); }); };
    const full = () => { const dt = t1.sub(t0).div(steps).toVar(), inside = bool(false).toVar(), tPrev = float(t0).toVar();
    Loop({ start: int(0), end: int(steps + 1), type: 'int', condition: '<', name: 'mi' }, ({ mi }) => {
      const t = t0.add(dt.mul(float(mi))).toVar(), sol = solid(t).toVar();
      If(inside.or(mi.equal(int(0))), () => { inside.assign(sol); }).ElseIf(sol, () => {
        const lo = float(tPrev).toVar(), hi = float(t).toVar();
        Loop({ start: int(0), end: int(refine), type: 'int', condition: '<', name: 'mk' }, () => { const mid = lo.add(hi).mul(0.5).toVar(); If(solid(mid), () => { hi.assign(mid); }).Else(() => { lo.assign(mid); }); });
        const sh = A.add(B.mul(hi)).toVar();
        hit.assign(cover(sh.xy).greaterThanEqual(thr)); tHit.assign(hi); Break();   /* the first crossing ends the march, hit or not: 14 reads at most */
      });
      tPrev.assign(t);
    }); };
    if (big) If(big, plain).Else(full); else full();
    return { hit, t: tHit, s: A.add(B.mul(tHit)).toVar() };
  };
  /** this pixel's number for the view pick: a PCG hash of the screen pixel (white, so it never lines up with the LOD hand-over's gradient noise), seed 0..1 a plant's own */
  const dither = (seed = float(0)) => hash(floor(screenCoordinate.x).add(floor(screenCoordinate.y).mul(4099)).add(floor(seed.mul(251)).mul(7919)));
  return { pickFrame, frameSpace, clipBox, march, dither };
}
