// Natural distribution of flowers: never a uniform scatter.
//   driftItems({ area, mix, density, seed, y | heightAt(x, z), weight(x, z), edge(x, z), drift })  -> items for botany.flowers.field
//   assignSpecies(points, mix, seed, { drift, edge })                                                 -> items, for points another sampler chose (Overgrown's skin.sample)
// How a meadow is arranged in nature, and here:
//   drifts   each species has its own slow noise field; a plant takes the species whose field is strongest where it stands (with a little chance), so species come in broad drifts with ragged borders
//   clumps   most plants grow in clumps round a parent (a Poisson cluster process: a centre, then a handful of plants round it, scattered more or less tightly per species); a quarter grow alone
//   patches  the density itself breathes: a slower noise thins some places to bare grass and crowds others
//   edges    woodland and hedgerow species (foxglove, cow parsley, bluebell, forget-me-not) are drawn to `edge(x, z)` (1 at a wall, a hedge or a path's side, 0 in the open)
import { mulberry, hashSeed, TAU, clamp } from './math.js';
import { BLOOMS, MIXES } from './blooms.js';

const EDGE_LOVERS = { foxglove: 1, 'cow-parsley': 0.9, bluebell: 0.8, 'forget-me-not': 0.6, 'queen-annes-lace': 0.4, clematis: 1 };
const CLUMP = { bluebell: [12, 0.5], 'forget-me-not': [8, 0.25], clover: [9, 0.3], buttercup: [7, 0.4], daisy: [8, 0.35], poppy: [5, 0.45], cornflower: [4, 0.35], 'cow-parsley': [4, 0.6], 'queen-annes-lace': [3, 0.6], lavender: [3, 0.5], foxglove: [3, 0.5], tulip: [6, 0.2], cosmos: [4, 0.4], allium: [4, 0.3], peony: [1, 0.3], rose: [1, 0.3], hydrangea: [1, 0.3] };

/** smooth value noise (2D), seeded */
export function noise2(seed) {
  const r = mulberry(seed), N = 256, g = new Float32Array(N); for (let i = 0; i < N; i++) g[i] = r();
  const h = (i, j) => g[(((i * 73856093) ^ (j * 19349663)) >>> 0) % N];
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const a = h(i, j) + (h(i + 1, j) - h(i, j)) * sx, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * sx; return a + (b - a) * sy; };
}
const mixOf = (mix) => { const m = typeof mix === 'string' ? MIXES[mix] ?? MIXES.meadow : mix; const names = Object.keys(m).filter((k) => BLOOMS[k] && !BLOOMS[k].hanging); return { names, w: names.map((k) => m[k]) }; };
/** the species chooser: a noise field per species, weighted by the mix and the edge preference */
function chooser(mix, seed, o = {}) {
  const { names, w } = mixOf(mix), tot = w.reduce((a, b) => a + b, 0) || 1, fields = names.map((n, i) => noise2(hashSeed('drift:' + n, seed + i))), scale = 1 / (o.drift ?? 3.2), rng = mulberry(hashSeed('pick', seed));
  return (x, z, edge = 0) => {
    let best = 0, bestS = -1, sum = 0; const sc = [];
    for (let i = 0; i < names.length; i++) { const f = fields[i](x * scale + i * 17.3, z * scale - i * 9.1), e = EDGE_LOVERS[names[i]] ?? EDGE_LOVERS[BLOOMS[names[i]].variety] ?? 0, s = (w[i] / tot) * Math.pow(f + 0.15, 4) * (1 + 3 * e * edge) * (e > 0.5 ? 0.4 + 0.6 * edge : 1) * (o.fit ? o.fit(names[i], x, z) : 1); sc.push(s); sum += s; if (s > bestS) { bestS = s; best = i; } }
    if (rng() < 0.42) { let a = rng() * sum; for (let i = 0; i < names.length; i++) { a -= sc[i]; if (a < 0) return names[i]; } }
    return names[best];
  };
}
const inArea = (A, x, z) => (A.type === 'rect' ? Math.abs(x - A.cx) <= A.w / 2 && Math.abs(z - A.cz) <= A.d / 2 : Math.hypot(x - A.cx, z - A.cz) <= A.r);
const areaOf = (A) => (A.type === 'rect' ? A.w * A.d : Math.PI * A.r * A.r);
const randIn = (A, rng) => { if (A.type === 'rect') return [A.cx + (rng() - 0.5) * A.w, A.cz + (rng() - 0.5) * A.d]; const a = rng() * TAU, r = Math.sqrt(rng()) * A.r; return [A.cx + Math.cos(a) * r, A.cz + Math.sin(a) * r]; };

export function driftItems(o) {
  const A = o.area ?? o.shape, seed = o.seed ?? 1, rng = mulberry(hashSeed('driftItems', seed)), pick = chooser(o.mix ?? 'meadow', seed, o), patch = noise2(hashSeed('patch', seed)), want = Math.round(areaOf(A) * (o.density ?? 10)), items = [];
  const yAt = (x, z) => (o.heightAt ? o.heightAt(x, z) : o.y ?? 0), wAt = (x, z) => (o.weight ? clamp(o.weight(x, z), 0, 1) : 1), eAt = (x, z) => (o.edge ? clamp(o.edge(x, z), 0, 1) : 0);
  const dens = (x, z) => clamp(Math.pow(patch(x * 0.17 + 3.1, z * 0.17 - 7.7), 1.6) * 1.9 + 0.08, 0, 1.4) * wAt(x, z);
  const push = (type, x, z, sc) => { items.push({ type, x, y: yAt(x, z), z, scale: sc, yaw: rng() * TAU, seed: seed * 100003 + items.length }); };
  let guard = 0;
  while (items.length < want && guard++ < want * 6) {
    const [cx, cz] = randIn(A, rng); if (rng() > dens(cx, cz)) continue;
    const type = pick(cx, cz, eAt(cx, cz)), [k, spread] = CLUMP[type] ?? CLUMP[BLOOMS[type]?.variety] ?? [4, 0.4], alone = rng() < 0.25, n = alone ? 1 : 1 + Math.floor(rng() * k * 1.6), base = 0.8 + 0.4 * rng();
    for (let i = 0; i < n && items.length < want; i++) {
      const a = rng() * TAU, d = i === 0 ? 0 : spread * Math.sqrt(-2 * Math.log(Math.max(rng(), 1e-6))) * 0.55, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!inArea(A, x, z) || wAt(x, z) < 0.05) continue;
      push(type, x, z, base * (0.85 + 0.3 * rng()) * (i === 0 ? 1.08 : 1));
    }
  }
  return items;
}
/** species for points chosen elsewhere: points = [{ x, y, z, edge? }] or a flat Float32Array of xyz; returns items for the field */
export function assignSpecies(points, mix = 'wildflower', seed = 1, o = {}) {
  const pick = chooser(mix, seed, o), rng = mulberry(hashSeed('assign', seed)), out = [], n = points.length / (points instanceof Float32Array ? 3 : 1);
  let prev = null;
  for (let i = 0; i < n; i++) {
    const p = points instanceof Float32Array ? { x: points[i * 3], y: points[i * 3 + 1], z: points[i * 3 + 2] } : points[i];
    let type = pick(p.x, p.z, p.edge ?? 0);
    if (prev && rng() < 0.35 && Math.hypot(p.x - prev.x, p.z - prev.z) < 0.6) type = prev.type;    // neighbours often share a clump
    out.push({ type, x: p.x, y: p.y ?? 0, z: p.z, scale: (p.scale ?? 1) * (0.8 + 0.45 * rng()), yaw: rng() * TAU, seed: seed * 100003 + i }); prev = out[out.length - 1];
  }
  return out;
}
