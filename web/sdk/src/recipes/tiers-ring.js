// @part job: the infinite ring's cells around the camera without garbage (tiers.js regen): a toroidal cache of 24 m cells, typed arrays made once, items re-placed into pooled objects tiers-ring.js. Each cell's items are a function of the cell alone (an integer hash, a fixed number of random draws per item), made once when the cell enters the window and kept in its slot (slot = (i mod D, j mod D), D = 2 x reach + 3): a crossing makes only the cells that entered, and only as many items as each needs (a cell turning from far to middle grows its list). What depends on the camera (middle or card, the distance growth of the height, dropped past the far edge) is worked out per crossing from the cached numbers, into pooled objects: no strings, closures, arrays or objects are made after the pools are full. Pure: no three.js, no DOM. const ring = createRing({ cell, reach, maxPerCell, seed, theme(i, j), yAt(x, z), weights: [n per variant] }) ring.fill(px, pz, count, visit) count(theme, r0, dCell) -> the cell's item count at this distance; visit(variant, x, y, z, g, yaw, phase, tint, dCell) for each item of each cell in reach, in a fixed order; g: the sum of three draws minus 1.5 ring.invalidate(x0, x1, z0, z1) a land edit's box: the cells it touches are made again (their heights re-read) when next asked for ring.stats { made (items made, all time), cells (cells made, all time), lastMadeItems, lastMadeCells, slots, bytes }
const STRIDE = 8;   /* x, z, y, variant, g, yaw, phase, tint */

/** an integer hash of a cell and a seed (no strings): the cell's random stream starts here */
export function cellHash(i, j, seed) { let h = Math.imul(i | 0, 0x9E3779B1) ^ Math.imul(j | 0, 0x85EBCA77) ^ Math.imul(seed | 0, 0xC2B2AE3D); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; }

export function createRing({ cell = 24, reach, maxPerCell, seed = 1, theme = () => 1, yAt = () => 0, weights }) {
  const D = 2 * reach + 3, N = D * D, MAX = Math.max(1, maxPerCell | 0);
  const items = new Float32Array(N * MAX * STRIDE), tagI = new Int32Array(N).fill(0x7fffffff), tagJ = new Int32Array(N), made = new Int32Array(N), rngS = new Uint32Array(N), r0 = new Float32Array(N), th = new Float32Array(N);
  const cum = new Float64Array(weights.length); let tot = 0; for (let k = 0; k < weights.length; k++) { tot += Math.max(0, weights[k]); cum[k] = tot; } if (!(tot > 0)) tot = 1;
  const stats = { made: 0, cells: 0, lastMadeItems: 0, lastMadeCells: 0, slots: N, bytes: items.byteLength + N * 24 };
  let S = 0;   /* the running random state (mulberry32) of the cell being made */
  const rnd = () => { S = (S + 0x6D2B79F5) | 0; let t = Math.imul(S ^ (S >>> 15), 1 | S); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const mod = (a) => ((a % D) + D) % D;
  /** the slot of cell (i, j), made fresh when another cell held it */
  function slotOf(i, j) {
    const s = mod(i) * D + mod(j); if (tagI[s] === i && tagJ[s] === j) return s;
    tagI[s] = i; tagJ[s] = j; made[s] = 0; S = cellHash(i, j, seed); r0[s] = rnd(); rngS[s] = S >>> 0; th[s] = theme(i, j); stats.cells++; stats.lastMadeCells++; return s;
  }
  /** make items of slot s up to n (the cell's own stream continues where it stopped: the same items whatever order the camera asked for them) */
  function grow(s, i, j, n) {
    n = Math.min(n, MAX); if (made[s] >= n) return; S = rngS[s] | 0;
    for (let k = made[s]; k < n; k++) {
      const o = (s * MAX + k) * STRIDE, x = (i + rnd()) * cell, z = (j + rnd()) * cell, t = rnd() * tot; let v = 0; while (v < cum.length - 1 && t > cum[v]) v++;
      items[o] = x; items[o + 1] = z; items[o + 2] = yAt(x, z); items[o + 3] = v; items[o + 4] = rnd() + rnd() + rnd() - 1.5; items[o + 5] = rnd() * Math.PI * 2; items[o + 6] = rnd(); items[o + 7] = rnd();
    }
    stats.made += n - made[s]; stats.lastMadeItems += n - made[s]; made[s] = n; rngS[s] = S >>> 0;
  }
  /** count(theme, r0, dCell) -> how many items the cell holds at this distance (the caller's density rule) */
  function fill(px, pz, count, visit) {
    stats.lastMadeItems = 0; stats.lastMadeCells = 0;
    const ci = Math.round(px / cell), cj = Math.round(pz / cell);
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) {
      const mx = (i + 0.5) * cell - px, mz = (j + 0.5) * cell - pz, d = Math.sqrt(mx * mx + mz * mz), s = slotOf(i, j), n = Math.min(MAX, count(th[s], r0[s], d)); if (n <= 0) continue;
      grow(s, i, j, n); const b = s * MAX * STRIDE;
      for (let k = 0; k < n; k++) { const o = b + k * STRIDE; visit(items[o + 3], items[o], items[o + 2], items[o + 1], items[o + 4], items[o + 5], items[o + 6], items[o + 7], d); }
    }
  }
  /** the cells touching a world box are forgotten (a land brush, an erode, a lake carve changed the heights under them) */
  function invalidate(x0, x1, z0, z1) { const i0 = Math.floor(x0 / cell), i1 = Math.floor(x1 / cell), j0 = Math.floor(z0 / cell), j1 = Math.floor(z1 / cell); let n = 0;
    for (let s = 0; s < N; s++) { const i = tagI[s], j = tagJ[s]; if (i >= i0 && i <= i1 && j >= j0 && j <= j1) { tagI[s] = 0x7fffffff; n++; } } return n; }
  return { fill, invalidate, stats, D, MAX };
}
