// town.js: people in a town of ours. The crowd (./crowd.js,./people.js) reads the town's own ground: the district's streets (pavements walked, carriageways crossed, shared lanes, quays; canals and water bodies never), its squares and parks, its lots (blocked) and its slopes; const tp = await createTownPeople(env, town, { preset: 'market day', area: { x, z, size }, knobs, weather, furnish: true }) town: createTown (../building-district.js) scene.add(tp.group); each frame tp.update(dt, camera) tp.set({ density: 1.4, time: 20, preset: 'Kyoto evening', sun }) tp.dispose() placesOfTown(town, o) -> { walkable, heightAt, seats, spots, rides, focus, area, stats } the ground alone (Node too: no three.js), for a test or another crowd sunFromFit(fit) our light's fit (sdk/src/light/time-of-day.js atTime) -> the people's sun, sky and ground light, in linear colour The knobs are people-presets.js PEOPLE_SCHEMA (the knob index's shape, with tiers and planner words); createTown(env, { people }) builds this for the whole town.
import { STREET_KINDS, distToLine } from '../../city/buildings/street.js';
import { presets, PEOPLE_SCHEMA, defaults, hourOf } from './people-presets.js';
import { mulberry32 } from '../../attrs/noise.js';

const CARRIAGE = new Set(['boulevard', 'main', 'high', 'residential']);
const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const bboxOf = (poly) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of poly) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); } return [x0, z0, x1, z1]; };
const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
function mulberry(a) { return mulberry32(a); }

/** which people a town has: the region from its style packs, the kind of place from its layout (a market hall makes a market; a high street, a street; lanes, a village) */
export function peopleOfTown(town) {
  const d = town.district ?? town, styles = new Set((d.lots ?? []).map((l) => l.style)), has = (...s) => s.some((x) => styles.has(x));
  const region = has('machiya', 'tokyo', 'japan-modern') ? 'japanese' : has('riad', 'kasbah') ? 'moroccan' : has('tuscan', 'amalfi', 'cycladic', 'roman', 'greek', 'italian') ? 'mediterranean'
    : has('english', 'georgian', 'medieval', 'fachwerk', 'dutch', 'nordic') ? 'english' : 'neutral';
  const kinds = new Set((d.streets ?? []).map((s) => s.kind)), market = (d.lots ?? []).some((l) => /market/.test(l.type ?? ''));
  const kind = market ? 'market' : kinds.has('high') || kinds.has('boulevard') || kinds.has('main') ? 'street' : (d.lots ?? []).length < 80 ? 'village' : 'street';
  return { region, kind };
}

/**
 * the town's ground for a crowd. o: { area: { x, z, size } (default the town's middle, at most 200 m), cell (m, 1), open (how much people like open ground off the streets, 0.45),
 *   benches (most benches, 10), cafes (most cafe fronts, 4), stalls (market stalls, 0 or the count), seed, kind ('market' lays stalls round the focus), region }
 * Returns { walkable(x, z) 0..1, heightAt(x, z) (the street's own surface: pavements stand 0.16 m over the road), seats [], spots [], rides [], focus, area, furniture [] (what to draw), sunlight(x, y, z) }
 */
export function placesOfTown(town, o = {}) {
  const d = town.district ?? town, lots = d.lots ?? [], streets = (d.streets ?? []).filter((s) => s.line?.length > 1), parks = d.parks ?? [], H = d.heightAt ?? (() => 0);
  const b = d.bounds ?? [-100, -100, 100, 100], size = o.area?.size ?? Math.min(200, Math.max(b[2] - b[0], b[3] - b[1])), area = { x: o.area?.x ?? (b[0] + b[2]) / 2, z: o.area?.z ?? (b[1] + b[3]) / 2, size };
  const cell = o.cell ?? 1, n = Math.ceil(size / cell), x0 = area.x - size / 2, z0 = area.z - size / 2, N = n * n, rnd = mulberry((o.seed ?? 1) * 7919 + 3);
  const W = new Float32Array(N), LIFT = new Float32Array(N), ON_STREET = new Uint8Array(N), LOT = new Int32Array(N).fill(-1), PARK = new Uint8Array(N), t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cx = (i) => x0 + ((i % n) + 0.5) * cell, cz = (i) => z0 + (Math.floor(i / n) + 0.5) * cell, idx = (x, z) => { const ix = Math.floor((x - x0) / cell), iz = Math.floor((z - z0) / cell); return ix < 0 || iz < 0 || ix >= n || iz >= n ? -1 : iz * n + ix; };
  /* lots and parks: rasterised by their bounding boxes */
  const lotBox = lots.map((l) => bboxOf(l.poly));
  const fill = (poly, box, f) => { const i0 = Math.max(0, Math.floor((box[0] - x0) / cell)), i1 = Math.min(n - 1, Math.floor((box[2] - x0) / cell)), j0 = Math.max(0, Math.floor((box[1] - z0) / cell)), j1 = Math.min(n - 1, Math.floor((box[3] - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * n + i; if (inPoly(poly, cx(k), cz(k))) f(k); } };
  lots.forEach((l, li) => fill(l.poly, lotBox[li], (k) => { LOT[k] = li; }));
  for (const p of parks) fill(p, bboxOf(p), (k) => { PARK[k] = 1; });
  /* streets: each cell takes the best street over it (a pavement beats the road it borders; a canal blocks unless a quay or a bridge street covers it) */
  for (const st of streets) {
    const K = { ...STREET_KINDS[st.kind || 'residential'], ...(d.streetStyle?.kinds?.[st.kind] ?? {}) }, half = st.width / 2, pav = Math.min(K.pavement ?? 0, half - 1.5), box = bboxOf(st.line);
    const i0 = Math.max(0, Math.floor((box[0] - half - x0) / cell)), i1 = Math.min(n - 1, Math.floor((box[2] + half - x0) / cell)), j0 = Math.max(0, Math.floor((box[1] - half - z0) / cell)), j1 = Math.min(n - 1, Math.floor((box[3] + half - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, dd = distToLine(st.line, cx(k), cz(k)); if (dd >= half) continue;
      if (st.kind === 'canal') { if (!ON_STREET[k]) { ON_STREET[k] = 2; W[k] = 0; } continue; }
      const w = pav > 0 ? (dd > half - pav ? 1 : 0.15) : 1, lift = pav > 0 && dd > half - pav ? 0.16 : 0.02;
      if (ON_STREET[k] !== 1 || w > W[k]) { W[k] = w; LIFT[k] = lift; } ON_STREET[k] = 1;
    }
  }
  /* open ground off the streets: liked less, never steep; then lots and water block everything */
  const openW = o.open ?? 0.45, slope = (x, z) => Math.hypot(H(x + 0.5, z) - H(x - 0.5, z), H(x, z + 0.5) - H(x, z - 0.5));
  for (let k = 0; k < N; k++) {
    const x = cx(k), z = cz(k);
    if (!ON_STREET[k]) { W[k] = PARK[k] ? 0.9 : slope(x, z) > 0.55 ? 0 : openW; LIFT[k] = 0.02; }
    if (LOT[k] >= 0) W[k] = 0;
    for (const wb of d.water ?? []) { const bb = wb.bounds; if (bb && x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && (d.floodAt?.(x, z) ?? H(x, z)) < wb.level) W[k] = 0; }
  }
  /* reached from a street: yards shut in by their block are left out (the crowd would spawn people there that never come out) */
  const seen = new Uint8Array(N), q = []; for (let k = 0; k < N; k++) if (ON_STREET[k] === 1 && W[k] > 0) { seen[k] = 1; q.push(k); }
  while (q.length) { const k = q.pop(), i = k % n, j = (k - i) / n; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= n || c >= n) continue; const kk = c * n + a; if (!seen[kk] && W[kk] > 0) { seen[kk] = 1; q.push(kk); } } }
  /* the town's edge: open ground more than 25 m from any building and 10 m from any street is country, not town (no one strolls the fields round a district) */
  const dist = (seed) => { const D = new Float32Array(N).fill(1e9), qq = []; for (let k = 0; k < N; k++) if (seed(k)) { D[k] = 0; qq.push(k); } for (let h = 0; h < qq.length; h++) { const k = qq[h], i = k % n, j = (k - i) / n; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= n || c >= n) continue; const kk = c * n + a; if (D[kk] > D[k] + cell) { D[kk] = D[k] + cell; if (D[kk] < 40) qq.push(kk); } } } return D; };
  const DL = dist((k) => LOT[k] >= 0), DS = dist((k) => ON_STREET[k] === 1);
  for (let k = 0; k < N; k++) if (!ON_STREET[k] && !PARK[k] && DL[k] > 25 && DS[k] > 10) W[k] = 0;
  let walkM2 = 0; for (let k = 0; k < N; k++) { if (!seen[k]) W[k] = 0; if (W[k] >= 0.5) walkM2 += cell * cell; }
  const walkable = (x, z) => { const k = idx(x, z); return k < 0 ? 0 : W[k]; };
  const heightAt = (x, z) => { const k = idx(x, z); return H(x, z) + (k < 0 ? 0 : LIFT[k]); };
  const open = (x, z) => { const k = idx(x, z); return k >= 0 && seen[k] && W[k] > 0 && ON_STREET[k] !== 1; };
  const free = (x, z, r) => { for (let a = 0; a < 8; a++) { const k = idx(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r); if (k < 0 || W[k] < 0.4) return false; } return walkable(x, z) >= 0.4; };
  const inArea = (x, z, m = 2) => Math.abs(x - area.x) < size / 2 - m && Math.abs(z - area.z) < size / 2 - m;

  /* each lot's street front: the middle of its first front edge, the way out, its length */
  const fronts = lots.map((l, li) => { const p = l.poly, k = (l.doorEdges?.[0] ?? l.fronts?.[0] ?? 0) % p.length, a = p[k], c = p[(k + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, ccw = area2(p) > 0;
    const t = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], out = ccw ? [t[1], -t[0]] : [-t[1], t[0]]; return { li, l, m: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], out, t, L, yaw: Math.atan2(out[0], out[1]) }; });
  const ahead = (f, dist) => [f.m[0] + f.out[0] * dist, f.m[1] + f.out[1] * dist];
  const seats = [], spots = [], furniture = [], rides = [];
  /* the focus: where the place's life is (the market hall, else the biggest open ground near the middle) */
  let focus = null; const hall = lots.find((l) => /market/.test(l.type ?? '') && inArea(...l.poly[0]));
  if (hall) { const bb = bboxOf(hall.poly); focus = { x: (bb[0] + bb[2]) / 2, z: (bb[1] + bb[3]) / 2, r: 26 }; }
  else if (['square', 'market', 'cafe'].includes(o.kind ?? 'square')) { let best = null; for (let t = 0; t < 600; t++) { const x = area.x + (rnd() - 0.5) * size * 0.7, z = area.z + (rnd() - 0.5) * size * 0.7; if (!open(x, z)) continue; let r = 1; while (r < 20 && free(x, z, r)) r += 1; if (!best || r > best.r) best = { x, z, r }; } if (best && best.r > 5) focus = { x: best.x, z: best.z, r: best.r * 2 }; }
  /* the square: open ground round the focus is walked as freely as a street (open ground elsewhere stays less liked, so yards and gaps are crossed, not lived in) */
  if (focus) { for (let k = 0; k < N; k++) if (W[k] > 0 && ON_STREET[k] !== 1 && Math.hypot(cx(k) - focus.x, cz(k) - focus.z) < focus.r * 1.5) W[k] = 1; walkM2 = 0; for (let k = 0; k < N; k++) if (W[k] >= 0.5) walkM2 += cell * cell; }

  /* shop windows and doors: every front in the area that opens onto walkable ground; doors are where people come and go */
  for (const f of fronts) {
    const [ax, az] = ahead(f, 1.2); if (!inArea(ax, az, 3) || walkable(ax, az) < 0.4) continue;
    if (f.l.use === 'shop' || f.l.use === 'cafe') spots.push({ x: f.m[0] + f.out[0] * 0.05, z: f.m[1] + f.out[1] * 0.05, yaw: f.yaw, kind: 'window', width: Math.min(4, f.L * 0.6) });
    spots.push({ x: f.m[0] + f.t[0] * f.L * 0.25, z: f.m[1] + f.t[1] * f.L * 0.25, yaw: f.yaw, kind: 'door' });
  }
  const doors = spots.filter((s) => s.kind === 'door'); if (doors.length > 40) { doors.sort((a, c) => Math.hypot(a.x - area.x, a.z - area.z) - Math.hypot(c.x - area.x, c.z - area.z)); const keep = new Set(doors.slice(0, 40)); for (let i = spots.length - 1; i >= 0; i--) if (spots[i].kind === 'door' && !keep.has(spots[i])) spots.splice(i, 1); }

  /* cafe fronts: a cafe, else a shop or a house front on a square or a wide pavement, with two tables of chairs where there is room */
  const region = o.region ?? peopleOfTown(town).region, chair = { mediterranean: 'taverna chair, blue', english: 'folding cafe chair, green', japanese: 'dining chair, oak', moroccan: 'country chair, rush seat' }[region] ?? 'bistro chair, bentwood';
  const table = region === 'mediterranean' ? 'taverna table' : region === 'english' ? 'cafe table, square' : 'bistro table';
  /* a square or wide open ground takes a terrace 2.4 m out (three chairs round each table); a pavement of 2.8 m or more a narrow one 1.5 m out (two chairs facing along it) */
  const terrace = (f) => { const [ax, az] = ahead(f, 2.4); if (inArea(ax, az, 4) && f.L > 4.5 && free(ax, az, 1.3) && (f.l.use === 'cafe' || open(ax, az) || f.l.use === 'shop')) return { d: 2.4, r: 1.0, wide: true };
    const [bx, bz] = ahead(f, 1.5); if (inArea(bx, bz, 4) && f.L > 4.5 && (f.l.use === 'cafe' || f.l.use === 'shop') && walkable(bx, bz) === 1 && walkable(...ahead(f, 2.3)) === 1) return { d: 1.5, r: 0.55, wide: false }; return null; };
  const near = (f) => (focus ? Math.hypot(f.m[0] - focus.x, f.m[1] - focus.z) : 0);
  const cafeFronts = fronts.map((f) => ({ f, T: terrace(f) })).filter((x) => x.T).sort((a, c) => (c.f.l.use === 'cafe') - (a.f.l.use === 'cafe') || c.T.wide - a.T.wide || near(a.f) - near(c.f));
  let tableId = 0; const used = [];
  for (const { f, T: TR } of cafeFronts) {
    if (used.length >= (o.cafes ?? 4)) break; const [mx, mz] = ahead(f, TR.d); if (used.some((u) => Math.hypot(u[0] - mx, u[1] - mz) < 9)) continue; used.push([mx, mz]);
    for (const s of [-1, 1]) {
      const tx = mx + f.t[0] * s * 1.25, tz = mz + f.t[1] * s * 1.25; if (walkable(tx, tz) < 0.4 || !free(tx, tz, TR.r)) continue; const id = tableId++, ty = heightAt(tx, tz);
      furniture.push({ id: 'furniture-table', preset: table, x: tx, y: ty, z: tz, yaw: f.yaw });
      const nC = TR.wide ? 2 + (rnd() < 0.5 ? 1 : 0) : 2, a0 = TR.wide ? rnd() * 0.6 : 0;
      for (let c = 0; c < nC; c++) { const a = f.yaw + Math.PI / 2 + a0 + (c / nC) * Math.PI * 2, R = 0.62, x = tx + Math.sin(a) * R, z = tz + Math.cos(a) * R, yaw = a + Math.PI;
        furniture.push({ id: 'furniture-seat', preset: chair, x, y: heightAt(x, z), z, yaw }); seats.push({ x, z, y: heightAt(x, z) + 0.45, yaw, kind: 'chair', table: id }); }
    }
  }
  /* benches: with a wall at their back on open ground (a square's edge), along a park's edge, by the water on a quay; facing out */
  const benches = []; const room = (x, z) => !benches.some((q2) => Math.hypot(q2.x - x, q2.z - z) < 11) && !used.some((u) => Math.hypot(u[0] - x, u[1] - z) < 6);
  const walls = []; lots.forEach((l, li) => { const p = l.poly, ccw = area2(p) > 0; for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 4) continue; const t = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], out = ccw ? [t[1], -t[0]] : [-t[1], t[0]];
    walls.push({ li, l, m: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], out, t, L, yaw: Math.atan2(out[0], out[1]) }); } });
  if (focus) walls.sort((a, c) => Math.hypot(a.m[0] - focus.x, a.m[1] - focus.z) - Math.hypot(c.m[0] - focus.x, c.m[1] - focus.z));
  for (const f of walls) { if (benches.length >= (o.benches ?? 10)) break; const [x, z] = ahead(f, 0.75); if (!inArea(x, z, 4) || !(open(x, z) || PARK[idx(x, z)]) || !free(...ahead(f, 1.9), 0.9) || !room(x, z) || f.L < 4 || rnd() < 0.35) continue;
    benches.push({ x: x + f.t[0] * f.L * -0.2, z: z + f.t[1] * f.L * -0.2, yaw: f.yaw }); }
  for (const p of parks) { const ccw = area2(p) > 0; for (let i = 0; i < p.length && benches.length < (o.benches ?? 10) + 4; i++) { const a = p[i], c = p[(i + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), t = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], inw = ccw ? [-t[1], t[0]] : [t[1], -t[0]];
    for (let s = 6; s < L - 6; s += 15) { const x = a[0] + t[0] * s + inw[0] * 1.6, z = a[1] + t[1] * s + inw[1] * 1.6; if (inArea(x, z, 3) && free(x, z, 0.8) && room(x, z)) benches.push({ x, z, yaw: Math.atan2(inw[0], inw[1]) }); } } }
  for (const st of streets.filter((s) => s.kind === 'quay')) for (let i = 0; i < st.line.length - 1 && benches.length < (o.benches ?? 10) + 6; i++) { const a = st.line[i], c = st.line[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]), t = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], side = st.waterSide ?? 1, wn = [-t[1] * side, t[0] * side];
    for (let s = 8; s < L - 8; s += 26) { const x = a[0] + t[0] * s + wn[0] * (st.width / 2 - 1.4), z = a[1] + t[1] * s + wn[1] * (st.width / 2 - 1.4); if (inArea(x, z, 3) && free(x, z, 0.7) && room(x, z)) benches.push({ x, z, yaw: Math.atan2(wn[0], wn[1]) }); } }
  for (const q2 of benches) { const y = heightAt(q2.x, q2.z); furniture.push({ id: 'furniture-seat', preset: 'park bench, cast iron', x: q2.x, y, z: q2.z, yaw: q2.yaw }); seats.push({ x: q2.x, z: q2.z, y: y + 0.44, yaw: q2.yaw, kind: 'bench', width: 1.6 }); }
  /* market stalls round the focus on a market day, counters facing the square's middle */
  const nStalls = o.stalls ?? ((o.kind ?? peopleOfTown(town).kind) === 'market' ? 8 : 0);
  if (focus && nStalls) { const STALLS = ['cheese stall, blue stripes', 'citrus, green awning']; /* two prototypes: each is one set of instanced draws */ let k = 0;
    for (let t = 0; t < 400 && k < nStalls; t++) { const a = rnd() * Math.PI * 2, r = focus.r * (0.45 + rnd() * 0.5), x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r; if (!open(x, z) || !free(x, z, 2.2) || furniture.some((f) => Math.hypot(f.x - x, f.z - z) < 5)) continue;
      const yaw = Math.atan2(focus.x - x, focus.z - z); furniture.push({ id: 'furniture-stall', preset: STALLS[k % STALLS.length], x, y: heightAt(x, z), z, yaw }); spots.push({ x: x + Math.sin(yaw) * 0.55, z: z + Math.cos(yaw) * 0.55, yaw, kind: 'stall', width: 2.4 }); k++; } }
  /* cyclists: the carriageways (and the shared lanes where the town has bicycles), each in its lane */
  const bikes = !!d.streetStyle?.bikes || region === 'japanese';
  for (const st of streets) { if (!(CARRIAGE.has(st.kind) || (bikes && st.kind === 'lane' && st.width >= 3.5))) continue; const pts = st.line.filter((p) => inArea(p[0], p[1], -20)); if (pts.length < 2 && st.line.length === 2) { const m = [(st.line[0][0] + st.line[1][0]) / 2, (st.line[0][1] + st.line[1][1]) / 2]; if (!inArea(m[0], m[1], -size)) continue; }
    rides.push({ points: st.line.map((p) => [p[0], p[1]]), width: CARRIAGE.has(st.kind) ? Math.max(2.4, st.width - 2 * Math.min(STREET_KINDS[st.kind]?.pavement ?? 0, st.width / 2 - 1.5)) : st.width * 0.6 }); }

  /* the sun on a person: a ray toward the sun against every lot's prism (its footprint up to its eaves), 1.5 m steps; set the direction with sunlight.dir = [x, y, z] */
  const G = 12, grid = new Map(); lots.forEach((l, li) => { const bb = lotBox[li]; for (let i = Math.floor(bb[0] / G); i <= Math.floor(bb[2] / G); i++) for (let j = Math.floor(bb[1] / G); j <= Math.floor(bb[3] / G); j++) { const key = i * 100003 + j; let a = grid.get(key); if (!a) grid.set(key, (a = [])); a.push(li); } });
  const maxTop = lots.reduce((m, l) => Math.max(m, l.top ?? 0), 0);
  const sunlight = (x, y, z) => { const s = sunlight.dir; if (!s || s[1] < 0.02) return 0; for (let t = 1; t < 120; t += 1.5) { const px = x + s[0] * t, py = y + s[1] * t, pz = z + s[2] * t; if (py > maxTop + 0.5) return 1;
    const a = grid.get(Math.floor(px / G) * 100003 + Math.floor(pz / G)); if (a) for (const li of a) { const l = lots[li], bb = lotBox[li]; if (py < (l.top ?? 0) && px >= bb[0] && px <= bb[2] && pz >= bb[1] && pz <= bb[3] && inPoly(l.poly, px, pz)) return 0; } } return 1; };
  sunlight.dir = null;
  /* at night the key light on people is the town's own street lamps (district lamps: [x, y, z, intensity]): each person's share falls off with the nearest lamps' distance */
  const lamps = (d.lamps ?? []).filter((l) => Math.abs(l[0] - area.x) < size / 2 + 20 && Math.abs(l[2] - area.z) < size / 2 + 20), LG = 10, lampGrid = new Map();
  for (const l of lamps) { const key = Math.floor(l[0] / LG) * 100003 + Math.floor(l[2] / LG); let a = lampGrid.get(key); if (!a) lampGrid.set(key, (a = [])); a.push(l); }
  const lamplight = (x, y, z) => { let s = 0; const i0 = Math.floor(x / LG), j0 = Math.floor(z / LG); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const l of lampGrid.get(i * 100003 + j) ?? []) { const d2 = (l[0] - x) ** 2 + (l[2] - z) ** 2 + (l[1] - y - 1) ** 2; s += (l[3] ?? 1) / (1 + d2 / 16); } return Math.min(1, s); };
  /* and the lit windows: close to a house front (DL, metres to the nearest lot) a person takes the glow of its ground-floor windows, strongest within a metre or two (a narrow lane is never dark) */
  const windowFill = (x, z) => { const k = idx(x, z); return k < 0 ? 0 : Math.max(0, Math.min(1, 1.15 - DL[k] / 4.5)); };
  const lit = (x, y, z) => (lit.mode === 'lamps' ? Math.min(1, lamplight(x, y, z) + 0.55 * windowFill(x, z)) : sunlight(x, y, z)); lit.mode = 'sun';
  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return { walkable, heightAt, seats, spots, rides, focus, area, furniture, sunlight: lit, sunDir: sunlight, lamps: lamps.length, region,
    stats: { walkableM2: Math.round(walkM2), seats: seats.length, benches: benches.length, cafes: used.length, stalls: spots.filter((s) => s.kind === 'stall').length, windows: spots.filter((s) => s.kind === 'window').length, doors: spots.filter((s) => s.kind === 'door').length, rides: rides.length, ms: +ms.toFixed(1) } };
}

/** how dark the fit's sky is: 0 day, 1 night (from the dome's top colour) */
export const nightOf = (fit) => { const top = fit.sky?.top ?? [0.36, 0.56, 0.84]; return Math.min(1, Math.max(0, (0.3 - (0.2 * top[0] + 0.7 * top[1] + 0.1 * top[2])) / 0.22)); };
/*
 * our light's fit (time-of-day.js: { sun: { azimuth, elevation, colour, intensity }, fill: { sky, ground, intensity }, haze }) as the people's light, lit by the SAME light as the scene:
 * three's lit surfaces give albedo x light / pi, the people's shader albedo x light, so every term is divided by pi.
 * At night the key is the town's street lamps from above (warm, each person's share by the nearest lamps: placesOfTown lamplight); the moon and sky only fill.
 */
export function sunFromFit(THREE, fit, o = {}) {
  const D = Math.PI / 180, el = (fit.sun?.elevation ?? 30) * D, az = (fit.sun?.azimuth ?? 250) * D, k = 1 / Math.PI, night = nightOf(fit), over = o.overcast ?? fit.clouds?.cover ?? 0, dull = 1 - 0.85 * Math.max(0, over - 0.5) * 2;
  const lin = (c, m = 1) => new THREE.Color().setRGB(...(c ?? [1, 1, 1])).convertSRGBToLinear().multiplyScalar(m);
  const sky = lin(fit.fill?.sky, (fit.fill?.intensity ?? 1.2) * k), ground = lin(fit.fill?.ground, (fit.fill?.intensity ?? 1.2) * k), haze = lin(fit.haze?.colour), hazeDensity = Math.max(0.0008, (fit.haze?.density ?? 0.0003) * 3);
  if (night > 0.5) return { dir: new THREE.Vector3(0.12, 1, 0.08).normalize(), colour: new THREE.Color(1, 0.7, 0.4).multiplyScalar((o.lampLight ?? 3) * k), sky, ground, haze, hazeDensity, visibility: 0.55, shadowTint: new THREE.Color(0.3, 0.32, 0.4), lamps: true };
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
  return { dir, colour: lin(fit.sun?.colour, (fit.sun?.intensity ?? 3) * (el > 0 ? 1 : 0.04) * dull * k), sky, ground, haze, hazeDensity,
    visibility: Math.max(0, Math.min(1, Math.sin(el) * 10)) * (1 - Math.max(0, over - 0.5) * 1.6), shadowTint: new THREE.Color(0.45, 0.5, 0.62), lamps: false };
}
/** the crowd for an hour: a market trades 7 to 18.5 h (stalls up, browsing); after it the square is a cafe square in the evening, a few couples late; pairs rise after dark */
export function crowdAt(baseKind, hour, knobs = {}) {
  const h = ((hour % 24) + 24) % 24, market = baseKind === 'market', open = market && h >= 7 && h < 18.5, evening = h >= 18.5 || h < 1, late = h >= 21.5 || h < 6;
  const kind = market ? (open ? 'market' : evening && !late ? 'cafe' : 'square') : baseKind;
  return { kind, stalls: !market || open, knobs: { ...(late && market ? { density: (knobs.density ?? 1) * 0.45 } : {}), ...(late ? { pairs: Math.max(knobs.pairs ?? 0.3, 0.6), children: Math.min(knobs.children ?? 0.1, 0.02), sitting: Math.max(knobs.sitting ?? 1, 1.8) } : {}), ...(market && !open ? { browsing: 0.2 } : {}) } };
}

/* furniture drawn instanced: */
async function drawFurniture(env, list) {
  const { THREE } = env, F = await import('../furniture/index.js'), group = new THREE.Group(), byKey = new Map(), made = [];
  group.name = 'town furniture';
  for (const f of list) { const k = f.id + '|' + f.preset; let a = byKey.get(k); if (!a) byKey.set(k, (a = [])); a.push(f); }
  const byFam = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const [k, items] of byKey) {
    const [id, preset] = k.split('|'); let proto;
    try { proto = F.createFurniture(env, id, { ...F.preset(id, preset) }, { lod: 2, castShadow: preset.startsWith('park bench') /* the stalls' shadow cost about 18 ms of the square's frame (33.2 against 15.3 with only their shadow off), their materials far less: stalls cast none */ }); } catch (e) { console.warn('town furniture', id, preset, e.message); continue; }
    made.push(proto); proto.group.updateMatrixWorld(true);
    const fam = (byFam[id] ??= Object.assign(new THREE.Group(), { name: id })); fam.userData.family = id; if (!fam.parent) group.add(fam);
    /* with the shared LOD service (lod-service.js): plain meshes sharing one geometry and material per part, adopted as one instanced kind each (its cull, hand-overs, impostors) */
    if (env.lod) { proto.group.traverse((o) => { if (!o.isMesh) return; for (const it of items) { const mm = new THREE.Mesh(o.geometry, o.material); mm.castShadow = o.castShadow; mm.receiveShadow = true; mm.name = id + ': ' + o.name; q.setFromAxisAngle(up, it.yaw ?? 0); mm.matrixAutoUpdate = false; mm.matrix.compose(new THREE.Vector3(it.x, it.y, it.z), q, one).multiply(o.matrixWorld); fam.add(mm); } }); continue; }
    proto.group.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, items.length); im.castShadow = o.castShadow; im.receiveShadow = true; im.name = id + ': ' + o.name; im.userData.family = id;
      items.forEach((it, i) => { q.setFromAxisAngle(up, it.yaw ?? 0); m.compose(new THREE.Vector3(it.x, it.y, it.z), q, one).multiply(o.matrixWorld); im.setMatrixAt(i, m); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); fam.add(im); });
  }
  let adopt = null; if (env.lod) { const L = await import('../lod-service.js'); group.updateMatrixWorld(true); adopt = L.adoptMeshes(env.lod, group, { THREE }); }
  return { group, adopt, count: list.length, kinds: byKey.size, update() { adopt?.sync(); }, dispose() { adopt?.release(); for (const p of made) p.dispose?.(); group.removeFromParent(); } };
}

/*
 * people in a town. o: { preset (people-presets.js presets: 'market day', 'Kyoto evening' ...), place, time, weather (ours or { rain, snow, temp }), knobs (PEOPLE_SCHEMA keys), area, cell,
 * furnish, seed, shadowLight (the host's sun, for the shadow map), sun }
 */
export async function createTownPeople(env, town, o = {}) {
  const { THREE, TSL, renderer } = env, P = await import('./people.js'), base = peopleOfTown(town), pr = o.preset ? presets[o.preset] : null;
  const place = { ...base, ...(pr?.place ?? {}), ...(o.place ?? {}) }; if (!o.place?.kind && !o.keepKind) place.kind = o.kind ?? base.kind;
  if (!o.place?.region && !o.keepRegion && base.region !== 'neutral') place.region = base.region;
  const places = placesOfTown(town, { ...o, kind: place.kind, region: place.region }), lib = env.lib ?? (o.furnish !== false ? (await import('../../materials/index.js')).createMaterialLibrary({ THREE, TSL }) : null);
  const furniture = o.furnish !== false && places.furniture.length ? await drawFurniture({ ...env, lib }, places.furniture) : null;
  const people = P.createPeople({ THREE, TSL, renderer, walkable: places.walkable, seats: places.seats, spots: places.spots, rides: places.rides, area: places.area, heightAt: places.heightAt, sunlight: places.sunlight,
    place, time: o.time ?? pr?.time ?? 12, weather: o.weather ?? pr?.weather ?? null, knobs: { ...(pr?.knobs ?? {}), ...(o.knobs ?? {}) }, seed: o.seed ?? 7, focus: places.focus, shadowLight: o.shadowLight, reducedMotion: o.reducedMotion, cell: o.cell ?? 1 });
  const group = new THREE.Group(); group.name = 'town people'; group.add(people.group); if (furniture) group.add(furniture.group);
  let wetT = 0, hour = hourOf(o.time ?? pr?.time ?? 12), baseKind = place.kind, baseKnobs = { ...defaults, ...(pr?.knobs ?? {}), ...(o.knobs ?? {}) }, lastKind = place.kind;
  const stalls = (on) => furniture?.group.children.forEach((g) => { if (g.userData.family === 'furniture-stall') g.visible = on; });
  const api = {
    group, people, places, furniture, schema: PEOPLE_SCHEMA,
    get stats() { return { ...places.stats, people: people.counts?.people ?? 0, cpuMs: +(people.cpuMs ?? 0).toFixed(2), counts: people.counts, name: people.autoName() }; },
    /* each frame: the crowd, and once a second the rain on each person (an umbrella keeps most of it off) through the canonical attributes */
    update(dt, camera) {
      people.update(dt, camera); furniture?.update(); wetT += dt; if (wetT < 1) return; wetT = 0; const w = people.weather ?? { rain: 0, snow: 0 };
      for (const a of people.crowd.agents) if (a.alive) people.setAttributes(a, { wetness: Math.min(1, (a.wetness ?? 0) * 0.9 + w.rain * (a.umbrella ? 0.04 : 0.25)), snow: Math.min(1, (a.snow ?? 0) * 0.92 + (w.snow ?? 0) * 0.12) });
    },
    /* the knobs (PEOPLE_SCHEMA keys), a preset, the place, time, weather, and the sun: { sun: people's sun } or { fit } (our light's fit, read by sunFromFit) */
    set(k = {}) {
      const s = { ...k }; if (k.fit) { s.sun = sunFromFit(THREE, k.fit, k); delete s.fit; }
      if (s.sun?.dir) { places.sunDir.dir = [s.sun.dir.x, s.sun.dir.y, s.sun.dir.z]; places.sunlight.mode = s.sun.lamps ? 'lamps' : 'sun'; }
      /* the hour reshapes the crowd (crowdAt): the market packs up, the square turns to its cafes and couples; a jump of more than two hours, or a new kind of place, fills it again at once */
      if (s.time != null || s.preset) {
        const pp = s.preset ? presets[s.preset] : null; if (pp) { baseKind = pp.place.kind; baseKnobs = { ...defaults, ...pp.knobs }; }
        const h = hourOf(s.time ?? pp?.time ?? hour), c = crowdAt(baseKind, h, baseKnobs), dh = Math.abs(((h - hour + 36) % 24) - 12);
        for (const key of ['density', 'pairs', 'children', 'sitting', 'browsing']) if (k[key] == null) s[key] = c.knobs[key] ?? baseKnobs[key];
        if (!k.place?.kind) s.place = { ...(s.place ?? {}), kind: c.kind };
        if (12 - dh > 2 || c.kind !== lastKind) s.repopulate = true; s.time = h; hour = h; lastKind = c.kind; stalls(c.stalls);
      }
      people.set(s);
    },
    dispose() { people.dispose(); furniture?.dispose(); group.removeFromParent(); },
  };
  { const c0 = crowdAt(baseKind, hour, baseKnobs); stalls(c0.stalls); if (c0.kind !== place.kind) api.set({ time: hour }); }
  if (o.sun) api.set({ sun: o.sun }); else if (o.fit) api.set({ fit: o.fit });
  return api;
}
