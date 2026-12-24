// city-skyline.js. Pure JS, no three.js: it makes typed arrays a worker or the main thread uploads. skylineGeometry(groups) -> { pos, nrm, col, idx, ranges: [{ start, count }] (one per group, in index units), tris } groups: [ [ { polygon, y, h, rgb }... ]... ] one group per block of a tile; a lot is its footprint prism (walls from y to y + h, a flat roof), flat shaded with a vertex colour. lotShell(spec) -> { polygon, y, h, rgb } from a building spec { footprint, ground, storeys, type, style, seed } (no building is made: the plan's own numbers) One tile (about 480 m) is ONE mesh and one draw; a block that has its real buildings built hides its range (the index buffer is rewritten without it), so nothing is drawn twice.
export const SKY = { floor: 3.2, roofRise: 1.4, tile: 480 };
const TYPE_H = { church: 16, cathedral: 38, tower: 28, campanile: 40, supertall: 150, glasstower: 120, penciltower: 160, diagridtower: 130, skyscraper: 110, castle: 22, mosque: 18, ottomanmosque: 22, temple: 14, pagoda: 24, townhall: 16, civic: 14, warehouse: 9, hangar: 14, containers: 7, barn: 9, windmill: 14, greektemple: 9, theatre: 10, stoa: 7, gate: 9, markethall: 11, kiosk: 3.5, ruin: 5 };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
/** a quiet colour for a style (its hash picks a warm or cool stone) varied a little by the lot's seed, so a skyline reads as buildings, not a wall of one grey */
export function colourOf(style = '', type = '', seed = 0) {
  const a = hash(String(style)), b = hash(String(type) + seed), glass = /glass|pencil|diagrid|corporate|supertall|office/.test(style + type), l = glass ? 0.46 + 0.12 * b : 0.58 + 0.2 * a + 0.1 * (b - 0.5);
  return glass ? [l * 0.62, l * 0.78, l] : [l * (0.95 + 0.1 * a), l * (0.86 + 0.1 * b), l * (0.74 + 0.1 * a)];
}
export function heightOf(spec) { const t = String(spec.type ?? 'house'), s = spec.storeys; if (Number.isFinite(+s) && +s > 0) return +s * SKY.floor + SKY.roofRise; return TYPE_H[t] ?? 8.5; }
export function lotShell(spec) { const rgb = colourOf(spec.style, spec.type, spec.seed ?? 0); return { polygon: spec.footprint, y: spec.ground ?? 0, h: heightOf(spec), rgb }; }
const area2 = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; };
export function skylineGeometry(groups) {
  let nv = 0, ni = 0; for (const g of groups) for (const l of g) { const n = l.polygon.length; nv += n * 4 + n; ni += n * 6 + (n - 2) * 3; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni), ranges = []; let v = 0, i = 0;
  for (const g of groups) {
    const start = i;
    for (const l of g) {
      const P = area2(l.polygon) < 0 ? l.polygon.slice().reverse() : l.polygon, n = P.length, y0 = l.y - 0.6, y1 = l.y + l.h, [r, gc, b] = l.rgb;
      for (let k = 0; k < n; k++) {
        const a = P[k], c = P[(k + 1) % n], ex = c[0] - a[0], ez = c[1] - a[1], L = Math.hypot(ex, ez) || 1, nx = ez / L, nz = -ex / L, shade = 0.82 + 0.18 * Math.abs(nx * 0.6 + nz * 0.8);   /* the wall's normal points out of a counter-clockwise footprint */
        const base = v; for (const [px, pz, py] of [[a[0], a[1], y0], [c[0], c[1], y0], [c[0], c[1], y1], [a[0], a[1], y1]]) { pos.set([px, py, pz], v * 3); nrm.set([nx, 0, nz], v * 3); col.set([r * shade, gc * shade, b * shade], v * 3); v++; }
        idx.set([base, base + 1, base + 2, base, base + 2, base + 3], i); i += 6;
      }
      const rb = v; for (let k = 0; k < n; k++) { pos.set([P[k][0], y1, P[k][1]], v * 3); nrm.set([0, 1, 0], v * 3); col.set([r * 0.62, gc * 0.6, b * 0.58], v * 3); v++; }
      for (let k = 1; k < n - 1; k++) { idx.set([rb, rb + k + 1, rb + k], i); i += 3; }
    }
    ranges.push({ start, count: i - start });
  }
  return { pos: pos.subarray(0, v * 3), nrm: nrm.subarray(0, v * 3), col: col.subarray(0, v * 3), idx: idx.subarray(0, i), ranges, tris: i / 3 };
}
