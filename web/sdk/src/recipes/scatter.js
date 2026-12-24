// Scattering and fitting for the recipes. scatter2D({ shape, n | density, radius, margin, cluster, seed }) -> [{ x, z, r }] points in a disc / rect, each with its OWN radius (the recipe's footprint), no two overlapping surfaceSamples(proxy, region, n, { radius, seed }) -> [{ p, n, r }] points + normals on a proxy's surface (strand roots), same rule in 3D fitProxy(proxy) -> { base, R, H, top, kind } a cylinder / sphere / box proxy as one footprint + height, the single input every recipe fits to The solver is the same idea as web/build-place.js `solve` (discs with a radius, pushed apart along the line between centres for a few passes, then a greedy keep that drops what cannot fit), reduced to what a recipe needs and with no module dependencies.
import { mulberry, TAU, clamp } from './util.js';
import { effectorStack } from '../fields/effectors.js';

class Grid {
  constructor(cs) { this.cs = cs; this.m = new Map(); }
  key(i, j, k = 0) { return ((i + 4096) * 8192 + (j + 4096)) * 8192 + (k + 4096); }
  add(it, x, y, z) { const k = this.key(Math.floor(x / this.cs), Math.floor(y / this.cs), Math.floor(z / this.cs)); let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(it); }
  near(x, y, z, fn) { const c = this.cs, i0 = Math.floor(x / c), j0 = Math.floor(y / c), k0 = Math.floor(z / c);
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const l = this.m.get(this.key(i0 + i, j0 + j, k0 + k)); if (l) for (const q of l) fn(q); } }
}

/** Resolve one disc item against a shape (disc or rect): clamp its centre so the whole disc stays inside. */
function inside(shape, x, z, r) {
  if (shape.type === 'rect') return [clamp(x, shape.cx - shape.w / 2 + r, shape.cx + shape.w / 2 - r), clamp(z, shape.cz - shape.d / 2 + r, shape.cz + shape.d / 2 - r)];
  const dx = x - shape.cx, dz = z - shape.cz, d = Math.hypot(dx, dz), m = Math.max(shape.r - r, 0); return d > m ? [shape.cx + dx / d * m, shape.cz + dz / d * m] : [x, z];
}
export const shapeArea = (s) => (s.type === 'rect' ? s.w * s.d : Math.PI * s.r * s.r);

/**
 * Relaxed points with their own radii.
 *  shape    { type: 'disc', cx, cz, r } | { type: 'rect', cx, cz, w, d }
 *  n        how many to try for (or density: points per m2; n = density * area)
 *  radius   a number, or (rng, i) => number: each point's own space
 *  margin   extra clearance between any two points (m)
 *  cluster  { count, spread, strength } points gather round `count` seed centres (spread in m, strength 0..1 = share of points that are gathered), so a field is patchy rather than even
 *  effectors  a stack of effectors (fields/effectors.js: refs [{ field: 'field.effector.sphere@1', params }] or effectorStack(refs)): their density channel scales the
 *           count locally (0 clears, 2 doubles) through the JS twin, the same numbers a material reads in TSL; heightAt(x, z) gives the y they are read at (default 0).
 *           Candidates are drawn at the stack's top density and kept with probability density / top (a second seeded stream), so with no effectors nothing changes.
 *  returns  points that fit; a crowded request returns fewer (never overlapping ones)
 */
export function scatter2D({ shape, n, density, radius = 0.05, margin = 0, cluster = null, seed = 1, passes = 6, effectors = null, heightAt = null }) {
  const stack = effectors ? (effectors.channel ? effectors : effectorStack(effectors)) : null, top = stack ? Math.max(stack.bound('density')[1], 0) : 1;
  const rng = mulberry(seed >>> 0), keepRng = stack ? mulberry((seed ^ 0x5bd1e995) >>> 0) : null, N = Math.round((n ?? density * shapeArea(shape)) * top), items = [];
  const R = typeof radius === 'function' ? radius : () => radius;
  const centres = cluster ? Array.from({ length: cluster.count ?? 4 }, () => { const a = rng() * TAU, d = Math.sqrt(rng()) * (shape.type === 'rect' ? Math.min(shape.w, shape.d) / 2 : shape.r); return [shape.cx + Math.cos(a) * d, shape.cz + Math.sin(a) * d]; }) : null;
  const draw = () => {
    if (centres && rng() < (cluster.strength ?? 0.7)) { const c = centres[Math.floor(rng() * centres.length)], a = rng() * TAU, d = Math.abs(gauss(rng)) * (cluster.spread ?? 0.3); return [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]; }
    if (shape.type === 'rect') return [shape.cx + (rng() - 0.5) * shape.w, shape.cz + (rng() - 0.5) * shape.d];
    const a = rng() * TAU, d = Math.sqrt(rng()) * shape.r; return [shape.cx + Math.cos(a) * d, shape.cz + Math.sin(a) * d];
  };
  for (let i = 0; i < N; i++) {
    const r = R(rng, i), [x, z] = draw();
    if (stack && !(keepRng() * top < stack.channel('density', [x, heightAt ? heightAt(x, z) : 0, z]))) continue;
    const [cx, cz] = inside(shape, x, z, r); items.push({ x: cx, z: cz, r, m: margin / 2, alive: true, i: items.length });
  }
  let maxR = 0; for (const it of items) maxR = Math.max(maxR, it.r + it.m);
  const cs = Math.max(maxR * 2, 1e-3);
  for (let pass = 0; pass < passes; pass++) {                    // relaxation: push overlapping pairs apart along their line, keep inside the shape
    const g = new Grid(cs); for (const it of items) g.add(it, it.x, 0, it.z); const dx = new Float64Array(items.length), dz = new Float64Array(items.length); let any = 0;
    for (const a of items) g.near(a.x, 0, a.z, (b) => { if (b.i <= a.i) return; const ex = a.x - b.x, ez = a.z - b.z, d = Math.hypot(ex, ez), need = a.r + a.m + b.r + b.m; if (d >= need) return; any++;
      const ux = d > 1e-6 ? ex / d : Math.cos(a.i), uz = d > 1e-6 ? ez / d : Math.sin(a.i), pen = (need - d) * 0.5 + 1e-4; dx[a.i] += ux * pen; dz[a.i] += uz * pen; dx[b.i] -= ux * pen; dz[b.i] -= uz * pen; });
    if (!any) break; for (const a of items) { const [x, z] = inside(shape, a.x + dx[a.i] * 0.9, a.z + dz[a.i] * 0.9, a.r); a.x = x; a.z = z; }
  }
  const keep = [], g = new Grid(cs);                              // greedy keep: first come first kept; a point that still overlaps one already kept is dropped
  for (const a of items) { let ok = true; g.near(a.x, 0, a.z, (b) => { if (ok && Math.hypot(a.x - b.x, a.z - b.z) < (a.r + a.m + b.r + b.m) * 0.999) ok = false; }); if (ok) { g.add(a, a.x, 0, a.z); keep.push({ x: a.x, z: a.z, r: a.r }); } }
  return keep;
}
function gauss(rng) { return Math.sqrt(-2 * Math.log(Math.max(rng(), 1e-9))) * Math.cos(TAU * rng()); }

/** A proxy as one footprint and height. proxy = { id, shape: 'cylinder' | 'sphere' | 'box', pos: [x, y, z] (centre), radius, height | w, h, d }. */
export function fitProxy(proxy) {
  const [x, y, z] = proxy.pos;
  if (proxy.shape === 'sphere') { const r = proxy.radius; return { kind: 'sphere', base: [x, y - r, z], R: r, H: 2 * r, top: y + r, center: [x, y, z], r }; }
  if (proxy.shape === 'box') { const { w, h, d } = proxy; return { kind: 'box', base: [x, y - h / 2, z], R: Math.min(w, d) / 2, Rout: Math.hypot(w, d) / 2, H: h, top: y + h / 2, center: [x, y, z], w, d, h }; }
  const r = proxy.radius, h = proxy.height; return { kind: 'cylinder', base: [x, y - h / 2, z], R: r, H: h, top: y + h / 2, center: [x, y, z], r, h };
}

/**
 * Points and outward normals on a proxy's surface for strand roots.
 *  region  'top' (upward faces; a sphere's cap above `capY`), 'side', 'rim' (the top edge of a cylinder), 'all'
 *  radius  each point's own space (number or (rng) => number); maxRadius (optional) bounds a radius function so the neighbour grid can use small cells (same result, much faster for tiny radii)
 */
export function surfaceSamples(proxy, region, n, { radius = 0.05, seed = 1, capY = -0.2, tries = 24, maxRadius } = {}) {
  const rng = mulberry(seed >>> 0), f = fitProxy(proxy), R = typeof radius === 'function' ? radius : () => radius, out = [], maxR = maxRadius ?? (typeof radius === 'number' ? radius : 0.2), g = new Grid(Math.max(maxR * 2, 1e-3));   // maxRadius: the largest radius a (rng) => r function can return; the grid cell is twice that, so a 0.006 m blade is not tested against everything within 0.4 m
  const cand = () => {
    if (f.kind === 'sphere') { let v; do { const u = rng() * 2 - 1, a = rng() * TAU, s = Math.sqrt(1 - u * u); v = [s * Math.cos(a), u, s * Math.sin(a)]; } while ((region === 'top' && v[1] < capY) || (region === 'side' && Math.abs(v[1]) > 0.7));
      return { p: [f.center[0] + v[0] * f.r, f.center[1] + v[1] * f.r, f.center[2] + v[2] * f.r], n: v }; }
    if (f.kind === 'box') { const sx = f.w / 2, sz = f.d / 2; if (region === 'top' || region === 'all' && rng() < 0.6) return { p: [f.center[0] + (rng() * 2 - 1) * sx, f.top, f.center[2] + (rng() * 2 - 1) * sz], n: [0, 1, 0] };
      const side = Math.floor(rng() * 4), y = f.base[1] + rng() * f.h, t = rng() * 2 - 1; return side < 2 ? { p: [f.center[0] + (side ? 1 : -1) * sx, y, f.center[2] + t * sz], n: [side ? 1 : -1, 0, 0] } : { p: [f.center[0] + t * sx, y, f.center[2] + (side === 3 ? 1 : -1) * sz], n: [0, 0, side === 3 ? 1 : -1] }; }
    const a = rng() * TAU, ca = Math.cos(a), sa = Math.sin(a);
    if (region === 'rim') return { p: [f.center[0] + ca * f.r * 0.97, f.top, f.center[2] + sa * f.r * 0.97], n: [ca * 0.5, 0.85, sa * 0.5] };
    if (region === 'top' || (region === 'all' && rng() < 0.3)) { const d = Math.sqrt(rng()) * f.r; return { p: [f.center[0] + ca * d, f.top, f.center[2] + sa * d], n: [0, 1, 0] }; }
    return { p: [f.center[0] + ca * f.r, f.base[1] + rng() * f.h, f.center[2] + sa * f.r], n: [ca, 0, sa] };
  };
  for (let i = 0; i < n; i++) for (let t = 0; t < tries; t++) {
    const c = cand(), r = R(rng, i); let ok = true; g.near(c.p[0], c.p[1], c.p[2], (q) => { if (ok && Math.hypot(c.p[0] - q.p[0], c.p[1] - q.p[1], c.p[2] - q.p[2]) < r + q.r) ok = false; });
    if (ok) { c.r = r; g.add(c, c.p[0], c.p[1], c.p[2]); out.push(c); break; }
  }
  return out;
}
