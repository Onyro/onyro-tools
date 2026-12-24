// STREET PROPS. A settlement plan in, placements out: no three.js, no file reads, a pure function of the plan and a seed. const R = planStreetProps(plan, { details: 1, cars: false, seed }) R.props [{ kind, preset?, model?, x, y, z, yaw, scale?, street, zone, from: 'street-props' }] point furniture. preset = a furniture Library preset id; model = a Library collection item (simready-<asset>, Q0 glb) R.trees [{ species, x, y, z, scale, yaw, seed, layer, street }] street trees and shrubs, in the greenery's own record (planLayers): species are our botany recipes (plane, linden, maple, cherry, box...), so the forest stack draws them as the Library trees (meshlet). Nothing here draws a tree: foliage.js and primitives are never used. R.markings { positions, indices, colors } one flat mesh: centre and edge lines, zebra crossings, stop lines (one draw call) R.junctions [{ x, z, deg, major, arms: [{ street, dx, dz, hw }] }] read from plan.junctions when the city plan exports them; else found from the street ends R.cars [{ x, z, yaw, street }] parked-car SLOTS as data, empty unless o.cars (off by default: our cars are poor and will be replaced; nothing here draws a car) R.stats counts per kind, the zone of each street, the share of trees that are Library species The rules are the endless city's (sdk/src/city/furniture.js: signals and bollards at the junction ends of arterials, bins along pavements, lamps every N m both sides, trees between lamps) carried over to a plan's streets { line, width, kind } (width is building line to building line, the pavement each side: street.js STREET_KINDS), and widened: benches and bins near shops and squares, bus stops on main roads, planters on high streets, street trees in suburbs, fences, barriers, poles and yard goods (NVIDIA SimReady) in industrial districts. Lamps are drawn by the street engine (street.js) already: o.lamps = true adds them. Dividing line with street.js: it draws the carriageway, gutters, kerbs, pavements, lamps, bollards on high streets and trees in pits on boulevards. This module adds what it does not: markings, crossings, signals, bus stops, benches, bins, planters, suburb trees, yard props. Placements stay clear of every street and of junction mouths.
const FURN = (s) => 'preset-furniture-' + s, SIM = (s) => 'simready-' + s;
const PAV = { boulevard: 5.5, main: 2.8, high: 3, residential: 1.8 }, MAJOR = new Set(['boulevard', 'main', 'high']), r2 = (v) => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (a, b = 0, c = 0, d = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647 + d * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hi = (x) => Math.round(x * 10);
export const PRESETS = {
  bench: [FURN('seat-park-bench-cast-iron'), FURN('seat-concrete-bench-timber-seat'), FURN('seat-garden-bench-teak')], bin: [FURN('street-litter-bin-round-with-a-lid'), FURN('street-litter-bin-timber-slats'), FURN('street-litter-bin-amsterdam-box')],
  bollard: [FURN('street-bollard-steel-with-bands'), FURN('street-bollard-concrete-ball')], signal: FURN('street-traffic-signal-vehicle-and-pedestrian-heads'), signalPed: FURN('street-traffic-signal-pedestrian-post'),
  stop: FURN('street-bus-stop-glass-shelter-with-a-bench'), stopFlag: FURN('street-bus-stop-flag-post'), stopBench: FURN('street-bus-stop-bench-and-flag'), sign: [FURN('street-sign-post-priority-diamond'), FURN('street-sign-post-keep-right'), FURN('street-sign-post-warning-triangle')],
  planter: [FURN('planter-concrete-bowl-lavender'), FURN('planter-terracotta-pot-geraniums'), FURN('planter-tall-cylinder-grass')], pole: [FURN('street-utility-pole-two-crossarms'), FURN('street-utility-pole-timber-with-wires')],
  lamp: [FURN('lamp-street-lamp-swan-neck'), FURN('lamp-street-lamp-globe-on-a-post')], bike: FURN('street-bike-rack-sheffield-stands-with-bikes'),
};
/* the yard props from the NVIDIA SimReady collection: Library item ids */
export const YARD = { fence: [SIM('barrier_fence_metal_a02'), SIM('barrier_fence_metal_a03')], bin: [SIM('bin_waste_b01'), SIM('bin_waste_a03')], pallet: [SIM('pallet_block_b02'), SIM('pallet_block_a03'), SIM('pallet_a01')],
  crate: [SIM('crate_plywood_b01'), SIM('crate_plywood_b03')], drum: [SIM('drum_fiber_a02'), SIM('drum_plastic_blue_a01'), SIM('wasteManagement_oilyWasteCan_fireSafe_a01')], sign: [SIM('sign_wetFloor_a01'), SIM('sign_warning_a04')], barrier: [SIM('rail_corner_a01')], forklift: [SIM('vehicle_forklift_orange_a01')] };
const SPECIES = { temperate: ['plane', 'linden', 'maple'], humid: ['cherry', 'maple', 'linden'], coastal: ['olive', 'plane', 'oleander'], hot: ['plane', 'olive', 'lemon'], cold: ['birch', 'linden', 'maple'] };
const SHRUB0 = ['box', 'hawthorn', 'hazel'];
const INDUSTRIAL = /industr|warehouse|factory|depot|storage|workshop|plant|yard|dock|port/i;

// ---------------------------------------------------------------- geometry
const cumOf = (line) => { const c = [0]; for (let i = 1; i < line.length; i++) c.push(c[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); return c; };
function polyAt(line, cum, t) { let i = 1; while (i < cum.length - 1 && cum[i] < t) i++; const a = line[i - 1], b = line[i], L = cum[i] - cum[i - 1] || 1, u = clamp((t - cum[i - 1]) / L, 0, 1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return { x: a[0] + dx * u, z: a[1] + dz * u, tx: dx / l, tz: dz / l }; }
const yawOf = (fx, fz) => Math.atan2(fx, fz);   // the furniture group is turned by rotation.y = yaw, so its local +z (the front) points at (sin yaw, cos yaw)
function streetIndex(streets) {
  const G = 24, grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  streets.forEach((st, si) => { if (st.track || st.kind === 'canal') return; for (let i = 0; i < st.line.length - 1; i++) { const a = st.line[i], b = st.line[i + 1], seg = [a[0], a[1], b[0], b[1], st.width / 2, si];
    for (let gi = Math.floor((Math.min(a[0], b[0]) - st.width) / G); gi <= Math.floor((Math.max(a[0], b[0]) + st.width) / G); gi++) for (let gj = Math.floor((Math.min(a[1], b[1]) - st.width) / G); gj <= Math.floor((Math.max(a[1], b[1]) + st.width) / G); gj++) { const k = key(gi, gj); (grid.get(k) ?? grid.set(k, []).get(k)).push(seg); } } });
  /** the clear distance to the nearest road edge other than street `self` (metres, negative inside a road) */
  return (x, z, self) => { let best = 1e9; for (const s of grid.get(key(Math.floor(x / G), Math.floor(z / G))) ?? []) { if (self instanceof Set ? self.has(s[5]) : s[5] === self) continue; const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1, t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / L2, 0, 1); best = Math.min(best, Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) - s[4]); } return best; };
}
/** junctions: the plan's own (plan.junctions: [{ x, z, arms: [{ street, dx, dz }] }]) or street ends that meet within 7 m, plus a street end that lands on the side of another */
function junctionsOf(plan, streets) {
  if (Array.isArray(plan.junctions) && plan.junctions.length) return plan.junctions.map((j) => ({ x: j.x, z: j.z, arms: j.arms.map((a) => ({ street: a.street, dx: a.dx, dz: a.dz, hw: (streets[a.street]?.width ?? 8) / 2 })), deg: j.arms.length, major: j.arms.some((a) => MAJOR.has(streets[a.street]?.kind)), from: 'plan' }));
  const ends = []; streets.forEach((st, si) => { if (st.track || st.kind === 'canal' || st.kind === 'stairs' || st.line.length < 2) return; for (const e of [0, 1]) { const L = st.line, p = e ? L.at(-1) : L[0], q = e ? L.at(-2) : L[1], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; ends.push({ si, x: p[0], z: p[1], dx: dx / l, dz: dz / l }); } });
  const used = new Uint8Array(ends.length), out = [];
  for (let i = 0; i < ends.length; i++) { if (used[i]) continue; const cl = [ends[i]]; used[i] = 1; for (let k = i + 1; k < ends.length; k++) if (!used[k] && Math.hypot(ends[k].x - ends[i].x, ends[k].z - ends[i].z) < 7) { used[k] = 1; cl.push(ends[k]); }
    if (cl.length < 2) continue; const x = cl.reduce((a, e) => a + e.x, 0) / cl.length, z = cl.reduce((a, e) => a + e.z, 0) / cl.length;
    out.push({ x, z, deg: cl.length, major: cl.some((e) => MAJOR.has(streets[e.si].kind)), arms: cl.map((e) => ({ street: e.si, dx: e.dx, dz: e.dz, hw: streets[e.si].width / 2 })), from: 'ends' }); }
  // crossings of two streets (a grid: the lines cross without sharing an end) and a street end that lands on the side of another (a T)
  const segs = []; streets.forEach((st, si) => { if (st.track || ['canal', 'stairs', 'alley'].includes(st.kind)) return; for (let i = 0; i < st.line.length - 1; i++) { const a = st.line[i], b = st.line[i + 1]; segs.push({ si, ax: a[0], az: a[1], bx: b[0], bz: b[1], l: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1 }); } });
  const nearJ = (x, z) => out.some((j) => Math.hypot(j.x - x, j.z - z) < 9), sgn = (s2) => ({ dx: (s2.bx - s2.ax) / s2.l, dz: (s2.bz - s2.az) / s2.l });
  for (let i = 0; i < segs.length; i++) for (let k = i + 1; k < segs.length; k++) { const A = segs[i], B = segs[k]; if (A.si === B.si) continue;
    if (Math.max(A.ax, A.bx) < Math.min(B.ax, B.bx) || Math.max(B.ax, B.bx) < Math.min(A.ax, A.bx) || Math.max(A.az, A.bz) < Math.min(B.az, B.bz) || Math.max(B.az, B.bz) < Math.min(A.az, A.bz)) continue;
    const rx = A.bx - A.ax, rz = A.bz - A.az, sx = B.bx - B.ax, sz = B.bz - B.az, den = rx * sz - rz * sx; if (Math.abs(den) < 1e-6) continue;
    const t = ((B.ax - A.ax) * sz - (B.az - A.az) * sx) / den, u = ((B.ax - A.ax) * rz - (B.az - A.az) * rx) / den; if (t < 0.01 || t > 0.99 || u < 0.01 || u > 0.99) continue;
    const x = A.ax + rx * t, z = A.az + rz * t; if (nearJ(x, z)) continue; const a = sgn(A), b = sgn(B), hwA = streets[A.si].width / 2, hwB = streets[B.si].width / 2;
    out.push({ x, z, deg: 4, major: MAJOR.has(streets[A.si].kind) || MAJOR.has(streets[B.si].kind), arms: [{ street: A.si, dx: a.dx, dz: a.dz, hw: hwA }, { street: A.si, dx: -a.dx, dz: -a.dz, hw: hwA }, { street: B.si, dx: b.dx, dz: b.dz, hw: hwB }, { street: B.si, dx: -b.dx, dz: -b.dz, hw: hwB }], from: 'cross' }); }
  for (const e of ends) { for (const B of segs) { if (B.si === e.si) continue; const hwB = streets[B.si].width / 2, rx = B.bx - B.ax, rz = B.bz - B.az, tt = clamp(((e.x - B.ax) * rx + (e.z - B.az) * rz) / (B.l * B.l), 0, 1), px = B.ax + rx * tt, pz = B.az + rz * tt;
    if (tt <= 0.02 || tt >= 0.98 || Math.hypot(e.x - px, e.z - pz) > hwB + 1.5 || nearJ(px, pz)) continue; const b = sgn(B);
    out.push({ x: px, z: pz, deg: 3, major: MAJOR.has(streets[e.si].kind) || MAJOR.has(streets[B.si].kind), arms: [{ street: e.si, dx: e.dx, dz: e.dz, hw: streets[e.si].width / 2 }, { street: B.si, dx: b.dx, dz: b.dz, hw: hwB }, { street: B.si, dx: -b.dx, dz: -b.dz, hw: hwB }], from: 'tee' }); break; } }
  return out;
}

// ---------------------------------------------------------------- markings (flat quads, one mesh)
function Marks(H) {
  const P = [], I = [], C = [];
  const quad = (a, b, c, d, y, col) => { const n = P.length / 3; for (const q of [a, b, c, d]) P.push(q[0], H(q[0], q[1]) + y, q[1]); I.push(n, n + 2, n + 1, n, n + 3, n + 2); for (let k = 0; k < 4; k++) C.push(col[0], col[1], col[2]); };
  /** a rectangle centred at (x, z) with its long side along (tx, tz): length l, width w */
  const rect = (x, z, tx, tz, l, w, y, col) => { const nx = -tz, nz = tx, a = l / 2, b = w / 2; quad([x - tx * a - nx * b, z - tz * a - nz * b], [x + tx * a - nx * b, z + tz * a - nz * b], [x + tx * a + nx * b, z + tz * a + nz * b], [x - tx * a + nx * b, z - tz * a + nz * b], y, col); };
  return { rect, quad, done: () => ({ positions: new Float32Array(P), indices: new Uint32Array(I), colors: new Float32Array(C) }) };
}
const WHITE = [0.78, 0.77, 0.72], YELLOW = [0.8, 0.62, 0.12];

/** the carriageway half width of a street and the pavement band (street.js: pav = min(kind pavement, half - 1.5), cw = half - pav) */
const bandOf = (st) => { const half = st.width / 2, pav = Math.min(PAV[st.kind] ?? 0, half - 1.5), pv = pav > 0 ? pav : 0; return { half, pav: pv, cw: half - pv }; };

export function planStreetProps(plan, o = {}) {
  const streets = plan.streets ?? [], H = plan.heightAt ?? (() => 0), seed = (o.seed ?? plan.knobs?.seed ?? 1) | 0, dk = clamp(o.details ?? plan.knobs?.details ?? 1, 0, 2);
  const props = [], trees = [], cars = [], stats = { byKind: {}, zones: {}, libraryTrees: 0, trees: 0 }, count = (k) => (stats.byKind[k] = (stats.byKind[k] ?? 0) + 1);
  const out = { props, trees, cars, markings: null, junctions: [], stats };
  if (!streets.length || dk <= 0) { out.markings = Marks(H).done(); return out; }
  const clearOf = streetIndex(streets), junctions = junctionsOf(plan, streets); out.junctions = junctions;
  const MK = Marks(H), centre = plan.centre ?? plan.area ?? { x: 0, z: 0 }, cxs = centre.x ?? centre.cx ?? 0, czs = centre.z ?? centre.cz ?? 0;
  const climate = plan.climate ?? 'temperate', sp = SPECIES[climate] ?? SPECIES.temperate, canopy = (plan.greenery?.layers ?? []).find((l) => l.role === 'canopy')?.mix?.map((m) => m.id).filter((id) => ['plane', 'linden', 'maple', 'cherry', 'birch', 'olive', 'lemon', 'oleander', 'ash', 'oak', 'beech'].includes(id)) ?? [];
  const under = (plan.greenery?.layers ?? []).filter((l) => l.role === 'understorey' || l.role === 'shrub').flatMap((l) => (l.mix ?? []).map((m) => m.id)).filter((id) => ['box', 'hawthorn', 'hazel', 'oleander', 'hedge'].includes(id)), SHRUB = under.length ? under : SHRUB0, treeIds = canopy.length ? canopy : sp, fps = (plan.footprints ?? []).map((f) => { const p = f.polygon ?? []; if (!p.length) return null; const x = p.reduce((a, q) => a + q[0], 0) / p.length, z = p.reduce((a, q) => a + q[1], 0) / p.length; return { x, z, ind: INDUSTRIAL.test((f.type ?? '') + ' ' + (f.use ?? '') + ' ' + (f.style ?? '')), shop: /shop|retail|market|cafe|store|commercial/i.test((f.type ?? '') + ' ' + (f.use ?? '')) }; }).filter(Boolean);
  const near = (x, z, r, key) => { let n = 0; for (const f of fps) if (f[key] && Math.hypot(f.x - x, f.z - z) < r) n++; return n; };
  const lift = (si) => 0.02 + si * 0.0015, jMouth = (x, z) => junctions.some((j) => Math.hypot(j.x - x, j.z - z) < Math.max(...j.arms.map((a) => a.hw)) + 5);
  const add = (kind, si, zone, x, z, fx, fz, extra = {}) => { const c = clearOf(x, z, extra.self ?? si); if (extra.self) delete extra.self; if (c < 0.35) return false; props.push({ kind, ...extra, x: r2(x), y: r2(H(x, z)), z: r2(z), yaw: +yawOf(fx, fz).toFixed(3), street: si, zone, from: 'street-props' }); count(kind); return true; };
  const tree = (si, x, z, species, size, layer = 'canopy') => { if (clearOf(x, z, si) < 0.6) return; const s = Math.round(hash(hi(x), hi(z), seed) * 1e6) + 1; trees.push({ species, x: r2(x), y: r2(H(x, z)), z: r2(z), scale: +size.toFixed(2), yaw: +(hash(s, 3) * 6.283).toFixed(3), seed: s, layer, street: si, from: 'street-props' }); count(layer === 'canopy' ? 'tree' : 'shrub'); stats.trees++; stats.libraryTrees += (species in SIZE) ? 1 : 0; };
  const SIZE = { plane: 22, linden: 18, maple: 14, cherry: 12, birch: 12, olive: 7, lemon: 4.2, oleander: 2.8, ash: 20, oak: 18, beech: 22, box: 1.5, hawthorn: 6, hazel: 5 };   // botany recipes (carpet-layers SIZE_OF / SIZE_EXTRA); a street tree is planted at 0.4 to 0.6 of its forest height

  // ---- per street ----
  const zoneOf = (st) => { const m = polyAt(st.line, cumOf(st.line), cumOf(st.line).at(-1) / 2), ind = near(m.x, m.z, 45, 'ind'), shops = near(m.x, m.z, 30, 'shop'); return st.zone ?? (ind >= 3 ? 'industrial' : st.kind === 'high' || shops >= 3 ? 'centre' : Math.hypot(m.x - cxs, m.z - czs) > (plan.area?.r ?? 120) * 0.55 ? 'suburb' : 'town'); };
  streets.forEach((st, si) => {
    if (st.track || ['canal', 'stairs', 'alley', 'quay'].includes(st.kind) || st.line.length < 2) return;
    const cum = cumOf(st.line), len = cum.at(-1), { half, pav, cw } = bandOf(st), zone = zoneOf(st); stats.zones[zone] = (stats.zones[zone] ?? 0) + 1;
    const ye = jMouth, endClear = half + 6, ok = (t) => t > endClear && t < len - endClear, asphalt = (PAV[st.kind] ?? 0) > 0, ind = zone === 'industrial';
    const at = (t, off, side) => { const p = polyAt(st.line, cum, t); return { x: p.x - p.tz * off * side, z: p.z + p.tx * off * side, tx: p.tx, tz: p.tz, nx: -p.tz * side, nz: p.tx * side }; };
    // markings: centre line (dashed on a residential street, a double line on the arterials), edge lines on the arterials; never inside a junction mouth
    if (asphalt && len > 14) {
      const dash = st.kind === 'residential', y = lift(si) + 0.014, step = dash ? 6 : 1.5;
      for (let t = endClear; t < len - endClear; t += step) { const p = polyAt(st.line, cum, t + (dash ? 1.5 : 0)); if (jMouth(p.x, p.z)) continue;
        if (dash) MK.rect(p.x, p.z, p.tx, p.tz, 3, 0.12, y, WHITE); else for (const s of [-0.1, 0.1]) MK.rect(p.x - p.tz * s, p.z + p.tx * s, p.tx, p.tz, step, 0.08, y, st.kind === 'boulevard' ? WHITE : YELLOW);
        if (st.kind !== 'residential' && cw > 5) for (const side of [-1, 1]) MK.rect(p.x - p.tz * (cw - 0.7) * side, p.z + p.tx * (cw - 0.7) * side, p.tx, p.tz, step, 0.12, y, WHITE); }
    }
    if (pav < 1.5) return;
    const D = dk * (ind ? 0.8 : 1), k = hash(si, seed);
    // benches and bins: near shops, squares and on the high street and boulevards
    const benchEvery = (st.kind === 'boulevard' ? 30 : st.kind === 'high' ? 38 : st.kind === 'main' ? 70 : 140) / D;
    let side = k < 0.5 ? 1 : -1; for (let t = benchEvery * 0.5; t < len; t += benchEvery, side = -side) {
      if (!ok(t) || zone === 'industrial') continue; const q = at(t, cw + pav * 0.5, side), shops = near(q.x, q.z, 25, 'shop'); if (hash(si, hi(t), 11) > (zone === 'centre' ? 0.75 : 0.35 + Math.min(0.4, shops * 0.1)) * Math.min(1, D)) continue;
      if (add('bench', si, zone, q.x, q.z, -q.nx, -q.nz, { preset: PRESETS.bench[Math.floor(hash(si, hi(t), 12) * 3)] })) { const b = at(t + 1.4, cw + pav * 0.5 + 0.2, side); add('bin', si, zone, b.x, b.z, -b.nx, -b.nz, { preset: PRESETS.bin[Math.floor(hash(si, hi(t), 13) * 3)] }); } }
    side = k < 0.5 ? -1 : 1; for (let t = 30; t < len; t += 55 / D, side = -side) { if (!ok(t) || hash(si, hi(t), 14) > 0.55) continue; const q = at(t, cw + 0.7, side); if (ind) add('bin', si, zone, q.x, q.z, -q.nx, -q.nz, { model: YARD.bin[Math.floor(hash(si, hi(t), 15) * YARD.bin.length)], scale: 1.4 }); else add('bin', si, zone, q.x, q.z, -q.nx, -q.nz, { preset: PRESETS.bin[Math.floor(hash(si, hi(t), 15) * 3)] }); }
    // bus stops on the main roads: one about every 220 m, alternating sides, the shelter at the back of the pavement facing the road, a flag post where the pavement is narrow
    if (MAJOR.has(st.kind) && len > 90) for (let t = Math.min(len * 0.5, 70), s = k < 0.5 ? 1 : -1; t < len - 40; t += 220 / Math.min(1.2, D), s = -s) { if (!ok(t)) continue; const wide = pav >= 2.8, q = at(t, wide ? half - 1.25 : cw + 0.5, s);
      add('busstop', si, zone, q.x, q.z, -q.nx, -q.nz, { preset: wide ? PRESETS.stop : PRESETS.stopFlag }) && count(wide ? 'busstop-shelter' : 'busstop-flag'); }
    // planters on the high street and the boulevards, pairs of pots by the kerb
    if ((st.kind === 'high' || st.kind === 'boulevard') && zone !== 'industrial') for (let t = 18, s = 1; t < len; t += 34 / D, s = -s) { if (!ok(t) || hash(si, hi(t), 21) > 0.5) continue; const q = at(t, cw + 0.55, s); add('planter', si, zone, q.x, q.z, -q.nx, -q.nz, { preset: PRESETS.planter[Math.floor(hash(si, hi(t), 22) * 3)] }); }
    // lamps on request (the street engine draws its own)
    if (o.lamps) for (let t = 14, s = 1; t < len; t += (st.kind === 'boulevard' ? 22 : 28) / D, s = -s) { if (!ok(t)) continue; const q = at(t, cw + 0.4, s); add('lamp', si, zone, q.x, q.z, -q.nx, -q.nz, { preset: PRESETS.lamp[Math.floor(hash(si, hi(t), 31) * 2)] }); }
    // street trees: boulevards both sides every 14 m; suburban and town residential streets every 18 m alternating; the species of the greenery's canopy (our botany recipes)
    if (zone !== 'industrial' && (st.kind === 'boulevard' || st.kind === 'residential' || (st.kind === 'main' && zone === 'suburb'))) {
      const every = (st.kind === 'boulevard' ? 14 : 18) / Math.min(1.5, Math.max(0.4, D)); let s = 1;
      for (let t = every * 0.6; t < len; t += every, s = -s) { if (!ok(t) || hash(si, hi(t), 41) > (zone === 'suburb' ? 0.85 : 0.6)) continue; const sidesN = st.kind === 'boulevard' ? [-1, 1] : [s], id = treeIds[Math.floor(hash(si, Math.floor(t / 60), 42) * treeIds.length)];
        for (const sd of sidesN) { const q = at(t, cw + (pav >= 2.4 ? 0.9 : 0.7), sd); tree(si, q.x, q.z, id, 0.48 + hash(si, hi(t), sd) * 0.2, 'canopy'); } }
      if (st.kind === 'boulevard' || zone === 'centre') for (let t = 20, s = 1; t < len; t += 30, s = -s) { if (!ok(t) || hash(si, hi(t), 43) > 0.6) continue; const q = at(t, cw + 0.45, s), id = SHRUB[Math.floor(hash(si, hi(t), 44) * SHRUB.length)]; tree(si, q.x, q.z, id, 0.8 + hash(si, hi(t), 45) * 0.3, 'shrub'); }
    }
    // industrial districts: a fence line behind the pavement with gates, barriers at the mouths, utility poles, pallets, crates and drums by the doors, a forklift in a yard
    if (ind) {
      const side0 = k < 0.5 ? 1 : -1, off = half + 0.9, pitch = 1.23;
      for (let t = endClear + 2, run = 0; t < len - endClear - 2; t += pitch, run++) { if (Math.floor(t / 38) % 4 === 3) continue; const q = at(t, off, side0), a = Math.atan2(q.tx, q.tz); add('fence', si, zone, q.x, q.z, q.nx, q.nz, { model: YARD.fence[run % 2 ? 1 : 0], along: [r2(q.tx * 100) / 100, r2(q.tz * 100) / 100] }); void a; }
      for (let t = 20, s = 1; t < len; t += 36, s = -s) if (ok(t)) { const q = at(t, cw + 0.8, s); add('pole', si, zone, q.x, q.z, -q.nx, -q.nz, { preset: PRESETS.pole[Math.floor(hash(si, hi(t), 51) * 2)] }); }
      for (let t = 16; t < len; t += 24) { if (!ok(t) || hash(si, hi(t), 52) > 0.6) continue; const q = at(t, off - 0.9 + 0.5, -side0), g = hash(si, hi(t), 53);
        for (let n = 0, m = 2 + Math.floor(g * 4); n < m; n++) { const kind = g < 0.33 ? 'pallet' : g < 0.66 ? 'drum' : 'crate', list = YARD[kind], ox = (n % 3) * 0.55, oz = Math.floor(n / 3) * 0.7; add(kind, si, zone, q.x + q.tx * ox - q.nx * oz, q.z + q.tz * ox - q.nz * oz, q.nx, q.nz, { model: list[Math.floor(hash(si, hi(t), 54 + n) * list.length)] }); }
        if (g > 0.8) add('sign', si, zone, q.x + q.tx * 2, q.z + q.tz * 2, q.nx, q.nz, { model: YARD.sign[Math.floor(g * 7) % 2] }); }
      if (len > 70 && hash(si, seed, 55) < 0.35 * Math.min(1, D)) { const q = at(len * 0.5, off + 3.5, side0); add('vehicle', si, zone, q.x, q.z, -q.nx, -q.nz, { model: YARD.forklift[0] }); }
    }
    // parked-car slots: DATA ONLY (o.cars), at the kerb every 6.4 m, a few in ten, nothing is drawn
    if (o.cars && asphalt && st.kind !== 'boulevard') for (let t = 12; t < len - 12; t += 6.4) for (const sd of [-1, 1]) { if (hash(si, hi(t), sd, 61) > (o.carChance ?? 0.35)) continue; const q = at(t, cw - 1.1, sd), x = q.x, z = q.z; if (!jMouth(x, z)) cars.push({ x: r2(x), z: r2(z), yaw: +Math.atan2(q.tx, q.tz).toFixed(3), street: si }); }
  });

  // ---- junctions: zebra crossings and stop lines on every arm of a three-way or larger meeting, signals at the major ones, bollards flanking each crossing ----
  const jy = (si) => lift(si) + 0.014;
  for (const j of junctions) {
    const hwMax = Math.max(...j.arms.map((a) => a.hw)), rc = hwMax + 2.2, own = new Set(j.arms.map((a) => a.street));
    for (const a of j.arms) { const st = streets[a.street]; if (!st || !(PAV[st.kind] > 0)) continue; const { cw, pav } = bandOf(st), px = -a.dz, pz = a.dx, cx = j.x + a.dx * rc, cz = j.z + a.dz * rc, y = jy(a.street);
      if (j.deg >= 3 && cw > 2.6) {
        for (let u = -cw + 0.6; u < cw - 0.3; u += 1.0) MK.rect(cx + px * u, cz + pz * u, a.dx, a.dz, 3, 0.5, y, WHITE);                           // zebra bars run along the traffic, a metre apart
        const sl = rc + 2.4; for (const s of [-1, 1]) MK.rect(j.x + a.dx * sl + px * s * cw * 0.5, j.z + a.dz * sl + pz * s * cw * 0.5, px, pz, cw - 0.5, 0.35, y, WHITE);   // stop lines, kerb to centre
        if (pav > 0) for (const s of [-1, 1]) for (const d of [-2.3, 2.3]) add('bollard', a.street, 'junction', cx + a.dx * d + px * s * (cw + 0.35), cz + a.dz * d + pz * s * (cw + 0.35), 0, 1, { preset: PRESETS.bollard[0], self: own });
      }
      if (j.major && j.deg >= 3 && pav > 0 && cw > 3) {   // a signal post for the traffic that approaches the junction on this arm, at the right-hand kerb beyond the stop line
        const sx = j.x + a.dx * (rc + 3.2) + px * (cw + 0.6), sz = j.z + a.dz * (rc + 3.2) + pz * (cw + 0.6); add('signal', a.street, 'junction', sx, sz, a.dx, a.dz, { preset: PRESETS.signal, junction: true, self: own });
        add('sign', a.street, 'junction', j.x + a.dx * (rc + 14) - px * (cw + 0.7), j.z + a.dz * (rc + 14) - pz * (cw + 0.7), a.dx, a.dz, { preset: PRESETS.sign[Math.floor(hash(hi(j.x), hi(j.z), a.street) * 3)], self: own });
      }
    }
  }
  // ---- squares: bins by the benches the settlement already places there ----
  for (const q of plan.squares ?? []) if (!q.green) for (let n = 0; n < Math.round(2 * dk); n++) { const a = hash(hi(q.x), hi(q.z), n) * 6.283, x = q.x + Math.cos(a) * q.r * 0.85, z = q.z + Math.sin(a) * q.r * 0.85; if (clearOf(x, z, -1) > 0.8) { props.push({ kind: 'bin', preset: PRESETS.bin[n % 3], x: r2(x), y: r2(H(x, z)), z: r2(z), yaw: +yawOf(-Math.cos(a), -Math.sin(a)).toFixed(3), street: -1, zone: 'square', from: 'street-props' }); count('bin'); } }
  out.markings = MK.done(); stats.markingQuads = out.markings.indices.length / 6; stats.library = { trees: stats.trees ? stats.libraryTrees / stats.trees : 1 };
  stats.total = props.length + trees.length; stats.junctions = junctions.length; stats.junctionsFrom = [...new Set(junctions.map((j) => j.from))].join('+') || 'none'; stats.signals = stats.byKind.signal ?? 0; stats.crossings = junctions.filter((j) => j.deg >= 3).reduce((a, j) => a + j.arms.length, 0);
  return out;
}
export default { planStreetProps, PRESETS, YARD };
