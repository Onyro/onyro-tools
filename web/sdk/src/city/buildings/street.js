// street.js: the street between the buildings. Street polylines in, geometry out: carriageway, gutters, kerbs with real height, pavements, shared-surface lanes, canals with quay walls, a terrain mesh from heightAt, and simple street furniture (lamps, bollards, trees in pits, utility poles with wires, bikes). Furniture members are deliberately plain so the app can swap them for better models later. Everything goes through the same six building materials and is chunked per cell so createStreet() merges it with the buildings.

import { buildingSystem, GB, lodSet, woodPack, glassPack, W_, G_, M_ } from './building.js';
import { toLinear, climateWeights } from './building-styles.js';
import { mulberry } from '../../recipes/util.js';
import { streetSegIndex } from './street-index.js';
import { makeSlicer } from '../slice.js';

// street kinds: total width is building line to building line; pavement each side; default surface
export const STREET_KINDS = {
  boulevard:   { pavement: 5.5, surface: 'asphalt', lamps: 'pole', trees: true, bollards: false, lampSpacing: 22 },
  main:        { pavement: 2.8, surface: 'asphalt', lamps: 'pole', trees: false, bollards: false, lampSpacing: 26 },
  high:        { pavement: 3.0, surface: 'asphalt', lamps: 'pole', trees: false, bollards: true, lampSpacing: 22 },
  residential: { pavement: 1.8, surface: 'asphalt', lamps: 'pole', trees: false, bollards: false, lampSpacing: 30 },
  lane:        { pavement: 0, surface: 'setts', lamps: 'bracket', trees: false, bollards: false, lampSpacing: 20 },
  alley:       { pavement: 0, surface: 'earth', lamps: 'bracket', trees: false, bollards: false, lampSpacing: 24 },
  quay:        { pavement: 0, surface: 'setts', lamps: 'pole', trees: true, bollards: true, lampSpacing: 24 },
  canal:       { pavement: 0, surface: 'water', lamps: 'none', trees: false, bollards: false, lampSpacing: 0 },
  stairs:      { pavement: 0, surface: 'flagstones', lamps: 'bracket', trees: false, bollards: false, lampSpacing: 18 },
};
const SURF = { asphalt: 0, setts: 1, flagstones: 2, slabs: 3, earth: 6, cycladic: 8, water: 9 };
const CELL = 48;

const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]], len2 = a => Math.hypot(a[0], a[1]);
function distToLine(line, x, z) {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], ab = sub2(b, a), L2 = ab[0] * ab[0] + ab[1] * ab[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / L2));
    best = Math.min(best, Math.hypot(x - a[0] - ab[0] * t, z - a[1] - ab[1] * t));
  }
  return best;
}
export { distToLine };

// resample a polyline every ~step metres, with tangents
function resample(line, step) {
  const out = [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], L = len2(sub2(b, a)), n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  out.push(line.at(-1));
  let s = 0;
  return out.map((p, i) => {
    const q = out[Math.min(i + 1, out.length - 1)], r = out[Math.max(i - 1, 0)], t = sub2(q, r), l = len2(t) || 1;
    if (i > 0) s += len2(sub2(p, out[i - 1]));
    return { p, t: [t[0] / l, t[1] / l], n: [-t[1] / l, t[0] / l], s };
  });
}

export async function createStreetscape({ cooperative = false, THREE, TSL, streets, heightAt = () => 0, seed = 1, style = {}, bounds = null, terrain = true, climate = 'temperate', avoid = [], parks = [], holes = [], pools = [] }) {
  const sys = buildingSystem(THREE, TSL);
  const rnd = mulberry(seed * 131 + 7);
  const cells = new Map(), slc = makeSlicer(cooperative);   /* the street loop hands the thread back every 8 ms when cooperative */
  const cellOf = (x, z) => { const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!cells.has(key)) cells.set(key, { sets: [lodSet(), lodSet(), lodSet()], x: 0, z: 0, n: 0 }); const c = cells.get(key); c.x += x; c.z += z; if ((++c.n & 31) === 0) for (const set of c.sets) for (const m in set) set[m].maybeFlush(); return c; };   /* Float32 segments past 120 vertices a set (building.js GB flushAt) */
  const lamps = [];
  const H = (x, z) => heightAt(x, z);

  // one record carries the street's colours: stone, kerb, joints, metal, timber
  const lin = toLinear, col = style.colours || {};
  const rec = sys.table.alloc();
  sys.table.write(rec, [
    [2, 1, 0, 1], [3, 1, 1, 1], [-1, 1, 2, 0], [...lin(col.joint || [0.95, 0.95, 0.93]), 0.3], [...lin(col.awning || [0.5, 0.15, 0.12]), 0],
    [...lin(col.frame || [0.1, 0.1, 0.1]), 17], [...lin([0.5, 0.5, 0.5]), 2], [...lin(col.metal || [0.07, 0.09, 0.08]), style.weathering ?? 1],
    [...lin(col.kerb || [0.62, 0.61, 0.58]), 2], [0, 0, 3, 0], [...lin(col.stone || [0.48, 0.46, 0.43]), 1], [0, 0, 0, 0],
    climateWeights(climate), [3, -1, 10, 0], [...lin(col.timber || [0.30, 0.22, 0.15]), 0], [0.5, 0, -1, 0.5],
    [1, 1, 1, 0], [0, 0, 0, 0],
  ]);
  sys.table.flush();

  const SXs = streetSegIndex(streets, { cell: 32, pad: 24 });   /* the street hash (this asked every street about every lamp and crossing point) */
  const near = (x, z, self) => { for (const s of SXs.near(x, z)) { if (s.si === self) continue; const o = streets[s.si]; if (o.kind === 'canal') continue; const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2)) : 0; if (Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) < o.width / 2 + 0.2) return true; } return false; };
  /* avoid is every building footprint and blocked() asked all of them for every lamp, tree and crossing point; a 24 m hash of their bounding boxes asks the few near the point */
  const AG = 24, avoidGrid = new Map(), ak = (i, j) => i * 73856093 ^ j * 19349663;
  for (const poly of avoid) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } const s = { poly, x0, x1, z0, z1 }; for (let i = Math.floor(x0 / AG); i <= Math.floor(x1 / AG); i++) for (let j = Math.floor(z0 / AG); j <= Math.floor(z1 / AG); j++) { const k = ak(i, j); (avoidGrid.get(k) ?? avoidGrid.set(k, []).get(k)).push(s); } }
  const blocked = (x, z) => { for (const s of avoidGrid.get(ak(Math.floor(x / AG), Math.floor(z / AG))) ?? []) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && inPoly(s.poly, x, z)) return true; return false; };

  for (let si = 0; si < streets.length; si++) { const st = streets[si]; await slc();
    const K = { ...STREET_KINDS[st.kind || 'residential'], ...(style.kinds?.[st.kind] || {}) };
    const W = st.width, half = W / 2;
    const surf = SURF[st.surface || style.surface?.[st.kind] || K.surface] ?? 0;
    const pav = Math.min(K.pavement, half - 1.5), cw = pav > 0 ? half - pav : half, lift = 0.02 + si * 0.0015;
    const S = resample(st.line, st.kind === 'canal' ? 3 : st.kind === 'stairs' ? 0.34 : 2);
    const pt = (smp, off, dy = 0) => { const x = smp.p[0] + smp.n[0] * off, z = smp.p[1] + smp.n[1] * off; return [x, H(x, z) + dy, z]; };
    const band = (a, b, o0, o1, dy0, dy1, kind, lods = [0, 1, 2]) => {
      const c = cellOf((a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2);
      const q = [pt(a, o0, dy0), pt(b, o0, dy0), pt(b, o1, dy1), pt(a, o1, dy1)];
      const nrm = dy0 === dy1 ? [0, 1, 0] : [a.n[0] * Math.sign(o0 - o1 || 1), 0, a.n[1] * Math.sign(o0 - o1 || 1)];
      for (const l of lods) c.sets[l].paving.poly(q, nrm, [[a.s, o0], [b.s, o0], [b.s, o1], [a.s, o1]], rec, kind);
    };
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1];
      const junction = near(a.p[0], a.p[1], si) || near(b.p[0], b.p[1], si);
      if (st.kind === 'stairs') { /* stair-lane: level treads with risers between */
        const ya = H(a.p[0], a.p[1]), yb = H(b.p[0], b.p[1]), c = cellOf(a.p[0], a.p[1]);
        const T = [pt(a, -half, 0), pt(b, -half, 0), pt(b, half, 0), pt(a, half, 0)].map(q => [q[0], ya + lift, q[2]]);
        for (const l of [0, 1, 2]) c.sets[l].paving.poly(T, [0, 1, 0], [[a.s, -half], [b.s, -half], [b.s, half], [a.s, half]], rec, 2);
        const r0 = pt(b, -half, 0), r1 = pt(b, half, 0), up = yb > ya, lo = Math.min(ya, yb) + lift, hi = Math.max(ya, yb) + lift;
        for (const l of [0, 1]) c.sets[l].paving.poly([[r0[0], lo, r0[2]], [r1[0], lo, r1[2]], [r1[0], hi, r1[2]], [r0[0], hi, r0[2]]], up ? [-a.t[0], 0, -a.t[1]] : [a.t[0], 0, a.t[1]], [[0, lo], [W, lo], [W, hi], [0, hi]], rec, 4);
        continue;
      }
      if (st.kind === 'canal') { /* water below the quays, stone quay walls */
        if (!style.hostWater) band(a, b, -half, half, -1.6, -1.6, 9); else band(a, b, -half, half, -2.2, -2.2, 2);      /* hostWater: the host floods the canal with its own water (recipes/building-district.js), so the bed is stone flags */
        for (const s of [-1, 1]) { const o = s * half; const c = cellOf(a.p[0], a.p[1]); const q = [pt(a, o, -2.2), pt(b, o, -2.2), pt(b, o, lift), pt(a, o, lift)]; for (const l of [0, 1, 2]) c.sets[l].paving.poly(q, [-a.n[0] * s, 0, -a.n[1] * s], [[a.s, -2.2], [b.s, -2.2], [b.s, 0], [a.s, 0]], rec, 10); }
        continue;
      }
      if (pav <= 0 || junction) { band(a, b, -half, half, lift, lift, surf); if (pav <= 0 && !junction && surf !== 6) band(a, b, -0.25, 0.25, lift + 0.002, lift + 0.002, 5, [0]); continue; }
      band(a, b, -cw + 0.3, cw - 0.3, lift, lift, surf);
      for (const s of [-1, 1]) {
        band(a, b, s * (cw - 0.3), s * cw, lift, lift, 5); /* gutter */
        const c = cellOf(a.p[0], a.p[1]), o = s * cw; /* kerb face */
        const q = [pt(a, o, lift), pt(b, o, lift), pt(b, o, lift + 0.14), pt(a, o, lift + 0.14)];
        for (const l of [0, 1]) c.sets[l].paving.poly(q, [-a.n[0] * s, 0, -a.n[1] * s], [[a.s, 0], [b.s, 0], [b.s, 0.14], [a.s, 0.14]], rec, 4);
        band(a, b, s * cw, s * (cw + 0.16), lift + 0.14, lift + 0.14, 4); /* kerb top */
        band(a, b, s * (cw + 0.16), s * half, lift + 0.14, lift + 0.14, st.pavementSurface != null ? SURF[st.pavementSurface] : 3);
      }
    }

    // ---- furniture -------------------------------------------------------------------------------------------------
    const len = S.at(-1).s, along = s => { let i = 0; while (i < S.length - 2 && S[i + 1].s < s) i++; const a = S[i], b = S[i + 1], f = (s - a.s) / Math.max(1e-6, b.s - a.s); return { p: [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f], n: a.n, t: a.t, s }; };
    const ok = (x, z) => !near(x, z, si) && !blocked(x, z);
    const lampKind = style.lamps ?? K.lamps;
    if (lampKind !== 'none' && K.lampSpacing > 0) for (let s = K.lampSpacing / 2, side = 1; s < len; s += K.lampSpacing, side = -side) {
      const a = along(s);
      if (lampKind === 'bracket') { /* wall lantern on a bracket at the building line */
        const o = side * (half - 0.15), x = a.p[0] + a.n[0] * o, z = a.p[1] + a.n[1] * o, y = H(x, z) + 3.6;
        if (!ok(x, z) && pav > 0) continue;
        const c = cellOf(x, z), dirIn = [-a.n[0] * side, 0, -a.n[1] * side], head = [x + dirIn[0] * 0.55, y, z + dirIn[2] * 0.55];
        c.sets[0].metal.beam([x, y + 0.25, z], [head[0], y + 0.25, head[2]], 0.02, 0.02, rec, M_.rail);
        c.sets[0].glass.cyl([head[0], y - 0.15, head[2]], [head[0], y + 0.2, head[2]], 0.14, 6, rec, glassPack(0.5, 0.9, 0.35, G_.lamp), { caps: true });
        lamps.push([head[0], y, head[2], 0.8]); /* lamp row: P x, y, z (m, world), intensity 0..1 → lamps[i] in the materials */
      } else {
        const o = side * (cw + 0.45), x = a.p[0] + a.n[0] * o, z = a.p[1] + a.n[1] * o, y0 = H(x, z) + 0.16;
        if (!ok(x, z)) continue;
        const c = cellOf(x, z), arm = [-a.n[0] * side * 0.9, 0, -a.n[1] * side * 0.9], top = y0 + 5.2, head = [x + arm[0], top - 0.2, z + arm[2]];
        for (const l of [0, 1]) {
          c.sets[l].metal.cyl([x, y0, z], [x, top, z], 0.065, l ? 4 : 8, rec, M_.rail, { r1: 0.05 });
          c.sets[l].glass.cyl([head[0], head[1] - 0.25, head[2]], [head[0], head[1], head[2]], 0.17, l ? 4 : 8, rec, glassPack(0.5, 1.0, 0.3, G_.lamp), { caps: true });
        }
        c.sets[0].metal.cyl([x, y0, z], [x, y0 + 0.6, z], 0.13, 8, rec, M_.rail, { r1: 0.08 });
        c.sets[0].metal.beam([x, top, z], [head[0], top, head[2]], 0.025, 0.025, rec, M_.rail);
        c.sets[0].metal.cyl([head[0], head[1], head[2]], [head[0], head[1] + 0.12, head[2]], 0.2, 8, rec, M_.rail, { caps: true, r1: 0.05 });
        lamps.push([head[0], head[1] - 0.2, head[2], 1]);
      }
    }
    if ((style.bollards ?? K.bollards) && pav > 0) for (let s = 1.2; s < len; s += 2.2) for (const side of [-1, 1]) {
      const a = along(s), o = side * (cw + 0.3), x = a.p[0] + a.n[0] * o, z = a.p[1] + a.n[1] * o; if (!ok(x, z)) continue;
      const y0 = H(x, z) + 0.16, c = cellOf(x, z);
      c.sets[0].metal.cyl([x, y0, z], [x, y0 + 0.85, z], 0.075, 8, rec, M_.rail, { caps: true, r1: 0.06 });
    }
    if ((style.trees ?? K.trees) && (pav >= 2.2 || st.kind === 'quay')) for (let s = 4 + rnd() * 3; s < len - 2; s += 7.5 + rnd() * 2) for (const side of [-1, 1]) {
      const a = along(s), o = st.kind === 'quay' ? side * (half - 1.2) : side * (cw + 1.3), x = a.p[0] + a.n[0] * o, z = a.p[1] + a.n[1] * o;
      if (!ok(x, z) || (st.kind === 'quay' && side !== (st.waterSide ?? 1))) continue;
      const y0 = H(x, z) + (st.kind === 'quay' ? lift : 0.16), c = cellOf(x, z), h = 3.2 + rnd() * 1.5, r = 1.9 + rnd() * 0.9;
      c.sets[0].metal.box([x, y0 + 0.01, z], [0.6, 0, 0], [0, 0.01, 0], [0, 0, 0.6], rec, M_.rail, p => [p[0], p[2]], ['-y']);
      for (const l of [0, 1]) {
        c.sets[l].wood.cyl([x, y0, z], [x, y0 + h, z], 0.15, l ? 4 : 7, rec, woodPack(W_.raw, 0.3, h), { r1: 0.11 });
        const blobs = l ? [[0, 0, 0, 1]] : [[0, 0, 0, 1], [0.7, 0.5, 0.3, 0.7], [-0.6, 0.7, -0.4, 0.65], [0.2, 1.1, -0.5, 0.55]];
        for (const [bx, by, bz, bs] of blobs) {
          c.sets[l].wood.dome([x + bx, y0 + h + by - 0.3, z + bz], r * bs, r * bs * 1.1, rec, woodPack(W_.foliage, 1, 1), l ? 6 : 10, l ? 2 : 4);
          const ring = []; for (let k = 0; k < (l ? 6 : 10); k++) { const ang = Math.PI * 2 * k / (l ? 6 : 10); ring.push([x + bx + Math.cos(ang) * r * bs, y0 + h + by - 0.3, z + bz + Math.sin(ang) * r * bs]); }
          c.sets[l].wood.poly(ring, [0, -1, 0], ring.map(p => [p[0], p[2]]), rec, woodPack(W_.foliage, 1, 1));
        }
      }
    }
    if (style.poles) { /* utility poles with sagging wires (Japan) */
      const side = st.poleSide ?? 1, polePts = [];
      for (let s = 3; s < len; s += 26 + rnd() * 6) {
        const a = along(s), o = side * (half - 0.35), x = a.p[0] + a.n[0] * o, z = a.p[1] + a.n[1] * o; if (near(x, z, si)) continue;
        const y0 = H(x, z), c = cellOf(x, z), tp = [x, y0 + 9, z];
        c.sets[0].masonry.cyl([x, y0 - 0.2, z], tp, 0.17, 8, rec, 2, { caps: true, r1: 0.13 });
        c.sets[1].masonry.cyl([x, y0 - 0.2, z], tp, 0.17, 4, rec, 2, { caps: true, r1: 0.13 });
        for (const hh of [8.4, 7.5]) c.sets[0].metal.beam([x - a.t[0] * 0.8, y0 + hh, z - a.t[1] * 0.8], [x + a.t[0] * 0.8, y0 + hh, z + a.t[1] * 0.8], 0.04, 0.04, rec, M_.rail);
        if (rnd() < 0.35) c.sets[0].metal.box([x - a.n[0] * side * 0.45, y0 + 6.4, z - a.n[1] * side * 0.45], [0.25, 0, 0], [0, 0.45, 0], [0, 0, 0.25], rec, M_.ac, p => [p[0] + p[2], p[1]], null);
        polePts.push({ x, z, y0, t: a.t, c });
      }
      for (let i = 0; i < polePts.length - 1; i++) {
        const A = polePts[i], B = polePts[i + 1];
        for (const [hh, off] of [[8.4, -0.7], [8.4, 0], [8.4, 0.7], [7.5, -0.5], [7.5, 0.5]]) {
          const p0 = [A.x + A.t[0] * off, A.y0 + hh, A.z + A.t[1] * off], p1 = [B.x + B.t[0] * off, B.y0 + hh, B.z + B.t[1] * off];
          let prev = p0;
          for (let k = 1; k <= 8; k++) { const f = k / 8, p = [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f - Math.sin(Math.PI * f) * 0.55, p0[2] + (p1[2] - p0[2]) * f]; A.c.sets[0].metal.cyl(prev, p, 0.012, 3, rec, M_.wire); prev = p; }
        }
      }
    }
    if (style.vending && st.kind !== 'canal') for (let s = 8 + rnd() * 10; s < len - 3; s += 16 + rnd() * 26) { /* vending machines against the walls */
      const side = rnd() < 0.5 ? -1 : 1, a = along(s), o = side * (half - 0.45), x = a.p[0] + a.n[0] * o, z = a.p[1] + a.n[1] * o; if (!ok(x, z)) continue;
      const y0 = H(x, z) + (pav > 0 ? 0.16 : lift), c = cellOf(x, z), d = [a.t[0], 0, a.t[1]], nIn = [-a.n[0] * side, 0, -a.n[1] * side];
      for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++) {
        const cc = [x + d[0] * k * 1.05, y0 + 0.92, z + d[2] * k * 1.05];
        c.sets[0].metal.box(cc, mul3(d, 0.5), [0, 0.92, 0], mul3(nIn, -0.36), rec, M_.ac, p => [p[0] + p[2], p[1]], null);
        const f = add3(cc, mul3(nIn, 0.37)), p0 = add3(add3(f, mul3(d, -0.42)), [0, -0.1, 0]), p1 = add3(add3(f, mul3(d, 0.42)), [0, -0.1, 0]);
        c.sets[0].glass.poly([p0, p1, add3(p1, [0, 0.9, 0]), add3(p0, [0, 0.9, 0])], nIn, [[0, 0], [1, 0], [1, 1], [0, 1]], rec, glassPack(rnd(), 0.85, 0.9, G_.sign));
      }
    }
    if (style.bikes) for (let s = 5 + rnd() * 6; s < len - 3; s += 9 + rnd() * 14) {
      const side = rnd() < 0.5 ? -1 : 1, a = along(s), n0 = 2 + Math.floor(rnd() * 3);
      for (let b = 0; b < n0; b++) {
        const o = side * (half - (pav > 0 ? 0.7 : 0.55)), x = a.p[0] + a.n[0] * o + a.t[0] * b * 0.6, z = a.p[1] + a.n[1] * o + a.t[1] * b * 0.6; if (!ok(x, z)) continue;
        bike(cellOf(x, z).sets[0].metal, x, H(x, z) + (pav > 0 ? 0.16 : lift), z, [a.n[0] * 0.9 + a.t[0] * 0.4, a.n[1] * 0.9 + a.t[1] * 0.4]);
      }
    }
  }
  // a plain bike: two wheels, a frame, handlebars, a saddle
  function bike(gb, x, y, z, dir) {
    const l = Math.hypot(dir[0], dir[1]), d = [dir[0] / l, 0, dir[1] / l], s = [-d[2], 0, d[0]], P = (f, h) => [x + d[0] * f, y + h, z + d[2] * f];
    for (const f of [-0.52, 0.52]) gb.cyl(add3(P(f, 0.34), mul3(s, -0.02)), add3(P(f, 0.34), mul3(s, 0.02)), 0.33, 10, rec, M_.wire, { caps: true });
    for (const [a, b] of [[P(-0.52, 0.34), P(0, 0.62)], [P(0, 0.62), P(0.45, 0.82)], [P(-0.52, 0.34), P(-0.1, 0.36)], [P(-0.1, 0.36), P(0, 0.62)], [P(-0.1, 0.36), P(0.45, 0.82)], [P(0.45, 0.82), P(0.52, 0.34)], [P(0, 0.62), P(-0.05, 0.9)]])
      gb.beam(a, b, 0.016, 0.016, rec, M_.rail);
    gb.beam(add3(P(0.45, 0.92), mul3(s, -0.28)), add3(P(0.45, 0.92), mul3(s, 0.28)), 0.014, 0.014, rec, M_.rail);
    gb.box(P(-0.07, 0.93), mul3(d, 0.12), [0, 0.03, 0], mul3(s, 0.06), rec, M_.wire, p => [p[0] + p[2], p[1]], null);
  }

  // ---- parks: trees scattered over open ground ----------------------------------------------------------------------
  for (const poly of parks) {
    await slc();
    let px0 = 1e9, pz0 = 1e9, px1 = -1e9, pz1 = -1e9; for (const p of poly) { px0 = Math.min(px0, p[0]); pz0 = Math.min(pz0, p[1]); px1 = Math.max(px1, p[0]); pz1 = Math.max(pz1, p[1]); }
    for (let x = px0 + 4; x < px1 - 3; x += 7) for (let z = pz0 + 4; z < pz1 - 3; z += 7) {
      const tx = x + (rnd() - 0.5) * 5, tz = z + (rnd() - 0.5) * 5; if (!inPoly(poly, tx, tz) || rnd() < 0.3) continue;
      const y0 = H(tx, tz), c = cellOf(tx, tz), h = 3 + rnd() * 2.5, r = 2 + rnd() * 1.4;
      for (const l of [0, 1]) {
        c.sets[l].wood.cyl([tx, y0 - 0.1, tz], [tx, y0 + h, tz], 0.17, l ? 4 : 7, rec, woodPack(W_.raw, 0.3, h), { r1: 0.12 });
        c.sets[l].wood.dome([tx, y0 + h - 0.4, tz], r, r * 1.15, rec, woodPack(W_.foliage, 1, 1), l ? 6 : 10, l ? 2 : 4);
        const ring = []; for (let k = 0; k < (l ? 6 : 10); k++) { const ang = Math.PI * 2 * k / (l ? 6 : 10); ring.push([tx + Math.cos(ang) * r, y0 + h - 0.4, tz + Math.sin(ang) * r]); }
        c.sets[l].wood.poly(ring, [0, -1, 0], ring.map(p => [p[0], p[2]]), rec, woodPack(W_.foliage, 1, 1));
      }
    }
  }

  // ---- terrain from heightAt, chunked per cell -------------------------------------------------------------------
  if (terrain && bounds) {
    const [x0, z0, x1, z1] = bounds, step = Math.max(2.5, Math.min(6, (x1 - x0) / 140));
    const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const ax = x0 + i * step, az = z0 + j * step, bx = ax + step, bz = az + step;
      if (streets.some(st => st.kind === 'canal' && distToLine(st.line, ax + step / 2, az + step / 2) < st.width / 2 + step * 0.7)) continue; /* leave the canal open */
      if (holes.some(poly => inPoly(poly, ax, az) && inPoly(poly, bx, az) && inPoly(poly, bx, bz) && inPoly(poly, ax, bz))) continue; /* a pit or sunken court cut into the ground */
      const q = [[ax, H(ax, az) - 0.02, az], [bx, H(bx, az) - 0.02, az], [bx, H(bx, bz) - 0.02, bz], [ax, H(ax, bz) - 0.02, bz]];
      const e1 = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], e2 = [q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]];
      let nrm = [e2[1] * e1[2] - e2[2] * e1[1], e2[2] * e1[0] - e2[0] * e1[2], e2[0] * e1[1] - e2[1] * e1[0]]; const nl = Math.hypot(...nrm); nrm = nrm.map(v => v / nl); if (nrm[1] < 0) nrm = nrm.map(v => -v);
      const c = cellOf(ax + step / 2, az + step / 2);
      for (const l of [0, 1, 2]) c.sets[l].paving.poly(q, nrm, q.map(p => [p[0], p[2]]), rec, 7);
    }
  }

  // preview water for bodies the buildings declared: flat cells under the level (the host draws real water with createLake)
  for (const pl of pools) {
    const [bx, bz, sx, sz] = pl.bounds, st = Math.max(2, Math.max(sx, sz) / 200), nx = Math.ceil(sx / st), nz = Math.ceil(sz / st), wet = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
    const ok = (i, j) => pl.floodAt(bx + (i + 0.5) * st, bz + (j + 0.5) * st) < pl.level, i0 = Math.floor((pl.seed[0] - bx) / st), j0 = Math.floor((pl.seed[1] - bz) / st), stack = [[i0, j0]];
    while (stack.length) { const [i, j] = stack.pop(); if (i < 0 || j < 0 || i >= nx || j >= nz || seen[i + j * nx]) continue; seen[i + j * nx] = 1; if (!ok(i, j)) continue; wet[i + j * nx] = 1; stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (!wet[i + j * nx]) continue; const x = bx + i * st, z = bz + j * st, q = [[x, pl.level, z], [x + st, pl.level, z], [x + st, pl.level, z + st], [x, pl.level, z + st]], c = cellOf(x + st / 2, z + st / 2);
      for (const l of [0, 1, 2]) c.sets[l].paving.poly(q, [0, 1, 0], q.map(p => [p[0], p[2]]), rec, 9); }
  }
  const chunks = []; for (const c of cells.values()) { await slc(); const packed = c.sets.map(set => Object.fromEntries(Object.entries(set).map(([m, g]) => [m, g.pack()]))); chunks.push({ footprint: [[c.x / c.n, c.z / c.n]], geometries: l => packed[l], dispose() {}, street: true }); c.sets = null; }   /* packed a block at a time, the plain arrays let go as it goes */
  return { chunks, lamps, record: rec, dispose() { sys.table.release([rec]); } };
}

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
function inPoly(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
