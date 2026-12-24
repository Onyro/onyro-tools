// canopy.js: THE CANOPY FIELD AND ITS RULE FOR THE GROUND. The trees decide the ground under them: every crown casts a soft shade (its species' own strength, older and bigger trees more), crowns combine as 1 - (1 - a)(1 - b) so a closed wood reads closed and a lone tree reads open; CLOSED canopy clears the tall grass and brings leaf litter, the EDGE (the wood's margin and its gaps) gets flowers and taller plants. One field from any planned trees (carpet-layers.js planLayers makes it from every tree-sized layer, the coral forest's trees too), read by the one density field (density.js: the knob `canopy`, the class `litter`) and by a layered carpet's own ground layers, so every carpet member of any kind follows the same rule. const F = canopyField(trees, { strength }) trees [{ x, z, r (crown radius m), shade 0..1 }] -> F.at(x, z) the closed canopy 0..1 (attribute x_canopy), F.edge(x, z) 0..1 (x_canopy_edge), F.count canopyRule(cls, v, c, e, k, drift) a class' density v (grass | flowers | shrubs | cover | overall | litter) under canopy c and edge e at strength k (the knob) -> the new density publishCanopy(key, F) / canopyNow() / onCanopy(fn) the bus: a plan publishes its field under a key;

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** how much light a species' crown holds back (0..1): beech and spruce cast deep shade, birch and pines a light one; any other member (the coral forest's trees, a new species) DEFAULT */
import { aliasLived } from './botany/lived.js';   /* a lived tree shades as its species */
export const SHADE_OF = { beech: 0.92, spruce: 0.9, linden: 0.86, maple: 0.84, plane: 0.82, oak: 0.74, ash: 0.62, hazel: 0.8, hawthorn: 0.72, box: 0.9, alder: 0.72, willow: 0.66, 'scots-pine': 0.6, 'stone-pine': 0.7, 'aleppo-pine': 0.52, cypress: 0.86, birch: 0.5, olive: 0.55, lentisk: 0.7, 'tree-fern': 0.7 };
aliasLived(SHADE_OF);
export const SHADE_DEFAULT = 0.7;
/** a crown shades a little past the planner's crown radius (the crowns spread into the gaps the spacing leaves; the low sun throws the shade wider) */
const SPREAD = 1.35, FALL = 0.35;
/** the margin round a crown that counts as the wood's edge (x its radius) */
const EDGE_REACH = 1.9;

/* THE KNOB: `canopy` on the density field (recipes.density.knobs.canopy), 0 the trees leave the ground alone.. 1 the full rule; a forest layer's own `shade` (0..1.3, the presets set it) scales its crowns */
export const CANOPY_KNOB = { key: 'canopy', def: 1, min: 0, max: 1, step: 0.05, tier: 'essential', label: 'Woodland floor', plain: 'How much the trees rule the ground under them: closed canopy clears the tall grass and lays leaf litter, the wood’s edge and its gaps get flowers and taller plants', words: ['woodland floor', 'forest floor', 'under the trees', 'leaf litter', 'shady ground', 'wood edge', 'forest edge', 'open wood', 'bare under the trees'] };

/** the canopy field over a list of crowns (see the header) */
export function canopyField(trees = [], o = {}) {
  const CELL = 12, key = (i, j) => i * 73856093 ^ j * 19349663, cells = new Map(), k0 = o.strength ?? 1; let n = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const t of trees) {
    const r = (t.r ?? 3) * SPREAD, s = Math.min(0.98, (t.shade ?? SHADE_DEFAULT) * k0), R = r * EDGE_REACH; if (!(r > 0) || !(s > 0)) continue; n++;
    x0 = Math.min(x0, t.x - R); x1 = Math.max(x1, t.x + R); z0 = Math.min(z0, t.z - R); z1 = Math.max(z1, t.z + R);
    for (let i = Math.floor((t.x - R) / CELL); i <= Math.floor((t.x + R) / CELL); i++) for (let j = Math.floor((t.z - R) / CELL); j <= Math.floor((t.z + R) / CELL); j++) { const kk = key(i, j); (cells.get(kk) ?? cells.set(kk, []).get(kk)).push(t.x, t.z, r, s); }
  }
  const look = (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  /** closed canopy: each crown's shade falls off to its rim as (1 - (d/r)^2)^0.55, crowns combine multiplicatively (the light that gets through all of them) */
  const at = (x, z) => { const L = look(x, z); if (!L) return 0; let open = 1; for (let q = 0; q < L.length; q += 4) { const d2 = ((x - L[q]) ** 2 + (z - L[q + 1]) ** 2) / (L[q + 2] * L[q + 2]); if (d2 < 1) open *= 1 - L[q + 3] * Math.pow(1 - d2, FALL); } return 1 - open; };
  /** the edge: half-closed canopy (a gap, thin crowns: 4c(1 - c)) and the band just outside the crowns (out to EDGE_REACH x the radius), both open to the sky */
  const edge = (x, z) => { const L = look(x, z); if (!L) return 0; let near = 0; for (let q = 0; q < L.length; q += 4) { const ex = x - L[q], ez = z - L[q + 1], d = Math.sqrt(ex * ex + ez * ez) / L[q + 2];   /* sqrt as both(): hypot allocated, and the memo must equal this to the bit */ if (d < EDGE_REACH) near = Math.max(near, (1 - sm(1.15, EDGE_REACH, d)) * Math.min(1, L[q + 3] * 1.3)); } const c = at(x, z); return Math.min(1, Math.max(4 * c * (1 - c), near * (1 - sm(0.35, 0.8, c)))); };
  if (o.memo === false) return { at, edge, count: n, bounds: n ? { x0, z0, x1, z1 } : null };
  /*
 * A ground carpet asks at() then edge() of the same point once for every class (grass, litter,
 * flowers, shrubs, cover), and edge() walked the crowns twice (its own loop, then at()): about 15 crown walks a point. ONE WALK A POINT, THE SAME NUMBERS: at and edge are worked out together in one pass over
 * the crowns and the last point is kept, so every later ask of that point is a lookup. Exact (byte for byte the values above). ?canopymemo=0 is the old two walks.
 */
  const M = new Float64Array([NaN, NaN, 0, 0]);   /* lx, lz, la, le: in a typed array, so a write boxes no number */
  const both = (x, z) => { if (x === M[0] && z === M[1]) return; M[0] = x; M[1] = z; const L = look(x, z); if (!L) { M[2] = 0; M[3] = 0; return; } let open = 1, near = 0;
    for (let q = 0; q < L.length; q += 4) { const dx = x - L[q], dz = z - L[q + 1], r = L[q + 2], dd = dx * dx + dz * dz, d2 = dd / (r * r); if (d2 < 1) open *= 1 - L[q + 3] * Math.pow(1 - d2, FALL); const d = Math.sqrt(dd) / r; if (d < EDGE_REACH) near = Math.max(near, (1 - sm(1.15, EDGE_REACH, d)) * Math.min(1, L[q + 3] * 1.3)); }
    const la = 1 - open; M[2] = la; M[3] = Math.min(1, Math.max(4 * la * (1 - la), near * (1 - sm(0.35, 0.8, la)))); };
  return { at: (x, z) => { both(x, z); return M[2]; }, edge: (x, z) => { both(x, z); return M[3]; }, exact: { at, edge }, count: n, bounds: n ? { x0, z0, x1, z1 } : null };
}

/*
 * THE SAME FIELD, ONE CARPET AT A TIME. F = canopyFieldLive({ strength });
 * F.add(tag, crowns) (a carpet's crowns, replacing its old ones), F.remove(tag), F.has(tag); F.at / F.edge / F.count / F.bounds as canopyField's (the same formulas; crowns in a cell combine in the order
 * they were added, so a value may differ from one whole build in the last bits). bounds only grow (a removed carpet's box stays: the density re-bake reads more, never less)
 */
export function canopyFieldLive(o = {}) {
  const CELL = 12, key = (i, j) => i * 73856093 ^ j * 19349663, cells = new Map(), byTag = new Map(), k0 = o.strength ?? 1, B = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }, M = new Float64Array([NaN, NaN, 0, 0]); let n = 0;
  const look = (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  function remove(tag) { const E = byTag.get(tag); if (!E) return; for (const kk of E.ks) { const A = cells.get(kk); if (!A) continue; const out = []; for (let q = 0; q < A.length; q += 5) if (A[q + 4] !== tag) out.push(A[q], A[q + 1], A[q + 2], A[q + 3], A[q + 4]); if (out.length) cells.set(kk, out); else cells.delete(kk); } n -= E.c; byTag.delete(tag); M[0] = NaN; }
  function add(tag, trees) { remove(tag); const ks = new Set(); let c = 0;
    for (const t of trees ?? []) { const r = (t.r ?? 3) * SPREAD, s = Math.min(0.98, (t.shade ?? SHADE_DEFAULT) * k0), R = r * EDGE_REACH; if (!(r > 0) || !(s > 0)) continue; c++;
      B.x0 = Math.min(B.x0, t.x - R); B.x1 = Math.max(B.x1, t.x + R); B.z0 = Math.min(B.z0, t.z - R); B.z1 = Math.max(B.z1, t.z + R);
      for (let i = Math.floor((t.x - R) / CELL); i <= Math.floor((t.x + R) / CELL); i++) for (let j = Math.floor((t.z - R) / CELL); j <= Math.floor((t.z + R) / CELL); j++) { const kk = key(i, j); let A = cells.get(kk); if (!A) cells.set(kk, (A = [])); A.push(t.x, t.z, r, s, tag); ks.add(kk); } }
    byTag.set(tag, { ks, c }); n += c; M[0] = NaN; }
  const both = (x, z) => { if (x === M[0] && z === M[1]) return; M[0] = x; M[1] = z; const L = look(x, z); if (!L) { M[2] = 0; M[3] = 0; return; } let open = 1, near = 0;
    for (let q = 0; q < L.length; q += 5) { const dx = x - L[q], dz = z - L[q + 1], r = L[q + 2], dd = dx * dx + dz * dz, d2 = dd / (r * r); if (d2 < 1) open *= 1 - L[q + 3] * Math.pow(1 - d2, FALL); const d = Math.sqrt(dd) / r; if (d < EDGE_REACH) near = Math.max(near, (1 - sm(1.15, EDGE_REACH, d)) * Math.min(1, L[q + 3] * 1.3)); }
    const la = 1 - open; M[2] = la; M[3] = Math.min(1, Math.max(4 * la * (1 - la), near * (1 - sm(0.35, 0.8, la)))); };
  return { add, remove, has: (tag) => byTag.has(tag), tags: () => [...byTag.keys()], at: (x, z) => { both(x, z); return M[2]; }, edge: (x, z) => { both(x, z); return M[3]; }, get count() { return n; }, get bounds() { return n ? { ...B } : null; } };
}

/** a class' density under the canopy (BVL habitat: woodland = smooth(0.18, 0.78, shade); grass density x (1 - 0.91 woodland)); c closed canopy, e edge, k the knob, drift the flower drift noise 0..1 */
export function canopyRule(cls, v, c, e, k = 1, drift = 0.5) {
  if (!(k > 0) || (!(c > 0) && !(e > 0))) return cls === 'litter' ? 0 : v;
  const wood = sm(0.18, 0.78, c) * k, ed = e * k;
  if (cls === 'litter') return Math.min(1, Math.max(wood, ed * 0.3));
  if (cls === 'grass') return Math.min(1, v * (1 - wood * 0.91) + (1 - v) * ed * 0.3);
  if (cls === 'flowers') return Math.min(1, v * (1 - wood) + (1 - v) * ed * 0.6 * (0.4 + 0.6 * drift));
  if (cls === 'shrubs') return Math.min(1, Math.max(v * (1 - wood * 0.6), ed * 0.7));
  if (cls === 'cover') return v * (1 - wood * 0.4);
  return v * (1 - wood * 0.8);
}

const BUS = (globalThis[Symbol.for('lens.canopy')] ??= { fields: new Map(), fns: new Set() });
/** publish a plan's canopy under a key (null removes it); every listener hears the key */
export function publishCanopy(key, F) { if (F && F.count) BUS.fields.set(key, F); else BUS.fields.delete(key); for (const fn of BUS.fns) { try { fn(key); } catch (e) { console.warn('canopy listener', e); } } }
/** every published canopy as one field (null when none) */
export function canopyNow() {
  const F = [...BUS.fields.values()]; if (!F.length) return null; if (F.length === 1) return F[0];
  const bs = F.map((f) => f.bounds), bounds = bs.every(Boolean) ? { x0: Math.min(...bs.map((b) => b.x0)), z0: Math.min(...bs.map((b) => b.z0)), x1: Math.max(...bs.map((b) => b.x1)), z1: Math.max(...bs.map((b) => b.z1)) } : null;   /* the merged field's box, so a canopy change tells the carpets only the wood's ground */
  return { count: F.reduce((a, f) => a + f.count, 0), bounds, at: (x, z) => 1 - F.reduce((o, f) => o * (1 - f.at(x, z)), 1), edge: (x, z) => Math.max(...F.map((f) => f.edge(x, z))) };
}
export function onCanopy(fn) { BUS.fns.add(fn); return () => BUS.fns.delete(fn); }
