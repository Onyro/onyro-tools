// crowd.js: where people go and how they move. CPU, allocation-free per frame after warm-up.
// Methods only (no code taken): flow fields on a nav grid (Dijkstra per destination, computed lazily, one per frame),
// Reynolds-style steering (seek, arrive, containment by a wall-distance field), anticipatory avoidance from the
// time-to-collision idea of Karamouzas, Skinner and Guy (2014), side-by-side walking for groups (Moussaïd et al. 2010).
import { busy, perM2, activities, pickW, hourOf } from './people-presets.js';
import { CLIP, CLIPS, gait, SEAT_H } from './bodies.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// ---------------------------------------------------------------- nav grid
class Heap { /* binary min-heap over (key, value) in typed arrays */
  constructor(n) { this.k = new Float32Array(n); this.v = new Int32Array(n); this.n = 0; }
  push(key, val) { let i = this.n++; if (i >= this.k.length) { const k = new Float32Array(this.k.length * 2), v = new Int32Array(this.k.length * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; }
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= key) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; } this.k[i] = key; this.v[i] = val; }
  pop() { const top = this.v[0], key = this.k[--this.n], val = this.v[this.n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= this.n) break; if (c + 1 < this.n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= key) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; }
    this.k[i] = key; this.v[i] = val; return top; }
}

export class NavGrid {
  constructor(walkable, area, cell = 1) {
    this.cell = cell; this.nx = Math.ceil(area.size / cell); this.nz = this.nx; this.x0 = area.x - area.size / 2; this.z0 = area.z - area.size / 2;
    const N = this.nx * this.nz; this.N = N;
    this.cost = new Uint8Array(N); this.area = 0;
    for (let iz = 0; iz < this.nz; iz++) for (let ix = 0; ix < this.nx; ix++) {
      let w = walkable(this.x0 + (ix + 0.5) * cell, this.z0 + (iz + 0.5) * cell); w = w === true ? 1 : w === false ? 0 : +w || 0;
      const i = iz * this.nx + ix; this.cost[i] = w > 0.02 ? clamp(Math.round(1 / w), 1, 12) : 0; if (w >= 0.5) this.area += cell * cell;
    }
    this.heap = new Heap(4096);
    this.wall = this.distanceFrom(i => this.cost[i] === 0, true); /* metres to the nearest blocked cell (area edges are open) */
    this.fields = new Map(); this.queue = []; this.computeMs = 0;
  }
  idx(x, z) { const ix = Math.floor((x - this.x0) / this.cell), iz = Math.floor((z - this.z0) / this.cell); return ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz ? -1 : iz * this.nx + ix; }
  ok(x, z) { const i = this.idx(x, z); return i >= 0 && this.cost[i] > 0; }
  centre(i) { return [this.x0 + (i % this.nx + 0.5) * this.cell, this.z0 + (Math.floor(i / this.nx) + 0.5) * this.cell]; }
  // nearest walkable cell to (x, z), searching outwards
  snap(x, z, maxR = 8) {
    const i0 = this.idx(clamp(x, this.x0 + 0.01, this.x0 + this.nx * this.cell - 0.01), clamp(z, this.z0 + 0.01, this.z0 + this.nz * this.cell - 0.01));
    if (i0 >= 0 && this.cost[i0]) return i0;
    const cx = i0 % this.nx, cz = Math.floor(i0 / this.nx);
    for (let r = 1; r <= maxR / this.cell; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const x2 = cx + dx, z2 = cz + dz;
      if (x2 >= 0 && z2 >= 0 && x2 < this.nx && z2 < this.nz && this.cost[z2 * this.nx + x2]) return z2 * this.nx + x2;
    }
    return -1;
  }
  // Dijkstra from seed cells (8-neighbour, no corner cutting); returns Float32 metres (Infinity where unreachable)
  distanceFrom(isSeed, wallMode = false, costScale = true) {
    const { nx, nz, N, cost, heap } = this, d = new Float32Array(N).fill(Infinity), c = this.cell;
    heap.n = 0;
    for (let i = 0; i < N; i++) if (isSeed(i)) { d[i] = 0; heap.push(0, i); }
    const S2 = Math.SQRT2;
    while (heap.n) {
      const key = heap.k[0], i = heap.pop(); if (key > d[i]) continue;
      const ix = i % nx, iz = (i - ix) / nx;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const x2 = ix + dx, z2 = iz + dz; if (x2 < 0 || z2 < 0 || x2 >= nx || z2 >= nz) continue;
        const j = z2 * nx + x2;
        if (!wallMode) { if (!cost[j]) continue; if (dx && dz && (!cost[iz * nx + x2] || !cost[z2 * nx + ix])) continue; }
        const nd = key + (dx && dz ? S2 : 1) * c * (wallMode || !costScale ? 1 : cost[j]);
        if (nd < d[j]) { d[j] = nd; heap.push(nd, j); }
      }
    }
    return d;
  }
  // flow toward a target cell: Int8 directions per cell (x, z * 127), computed from the distance field
  makeField(target) {
    const t0 = performance.now(), { nx, nz, N, cost } = this, d = this.distanceFrom(i => i === target), dir = new Int8Array(N * 2);
    for (let i = 0; i < N; i++) {
      if (!cost[i] || d[i] === Infinity) continue;
      const ix = i % nx, iz = (i - ix) / nx; let best = d[i], bx = 0, bz = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const x2 = ix + dx, z2 = iz + dz; if (x2 < 0 || z2 < 0 || x2 >= nx || z2 >= nz) continue;
        const j = z2 * nx + x2; if (!cost[j] || (dx && dz && (!cost[iz * nx + x2] || !cost[z2 * nx + ix]))) continue;
        if (d[j] < best) { best = d[j]; bx = dx; bz = dz; }
      }
      const l = Math.hypot(bx, bz) || 1; dir[i * 2] = Math.round(bx / l * 127); dir[i * 2 + 1] = Math.round(bz / l * 127);
    }
    this.computeMs += performance.now() - t0;
    return { d, dir, target };
  }
  field(key, targetCell) {
    const f = this.fields.get(key); if (f) { f.used = performance.now(); return f; }
    if (!this.queue.some(q => q.key === key)) this.queue.push({ key, targetCell });
    return null;
  }
  // compute queued fields within a time budget; keep the 80 most recently used
  pump(budgetMs = 2.5) {
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const { key, targetCell } = this.queue.shift(); const f = this.makeField(targetCell); f.used = performance.now(); this.fields.set(key, f);
      if (this.fields.size > 80) { let old = null; for (const [k, v] of this.fields) if (!old || v.used < old[1].used) old = [k, v]; this.fields.delete(old[0]); }
    }
  }
  // smooth flow direction at (x, z): bilinear over the 4 nearest cell centres (skipping blocked ones)
  flow(f, x, z, out) {
    const fx = (x - this.x0) / this.cell - 0.5, fz = (z - this.z0) / this.cell - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    let vx = 0, vz = 0, w = 0;
    for (let k = 0; k < 4; k++) {
      const cx = ix + (k & 1), cz = iz + (k >> 1); if (cx < 0 || cz < 0 || cx >= this.nx || cz >= this.nz) continue;
      const i = cz * this.nx + cx; if (!this.cost[i] || f.d[i] === Infinity) continue;
      const wk = (k & 1 ? tx : 1 - tx) * (k >> 1 ? tz : 1 - tz) + 1e-4; vx += f.dir[i * 2] * wk; vz += f.dir[i * 2 + 1] * wk; w += wk;
    }
    const l = Math.hypot(vx, vz); if (!w || l < 1e-3) return false; out[0] = vx / l; out[1] = vz / l; return true;
  }
  // distance to the nearest wall at (x, z) and its gradient (pointing away from walls)
  wallAt(x, z, out) {
    const i = this.idx(x, z); if (i < 0) { out[0] = 9; out[1] = 0; out[2] = 0; return out; }
    const w = this.wall, nx = this.nx, ix = i % nx, iz = (i - ix) / nx;
    const g = (a, b) => (a === Infinity || b === Infinity ? 0 : (a - b));
    const l = ix > 0 ? w[i - 1] : w[i], r = ix < nx - 1 ? w[i + 1] : w[i], u = iz > 0 ? w[i - nx] : w[i], dn = iz < this.nz - 1 ? w[i + nx] : w[i];
    out[0] = w[i] === Infinity ? 9 : w[i] - this.cell * 0.5; out[1] = g(r, l); out[2] = g(dn, u);
    const gl = Math.hypot(out[1], out[2]) || 1; out[1] /= gl; out[2] /= gl; return out;
  }
  // clear straight line (samples every half cell)
  los(x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / (this.cell * 0.5));
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.ok(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
    return true;
  }
}

// ---------------------------------------------------------------- the crowd
export function createCrowd({ walkable, seats = [], spots = [], rides = [], area, heightAt = () => 0, cell = 1, rng, onSpawn, onDespawn, place, knobs, focus = null, plantedFoot = null }) {
  const nav = new NavGrid(walkable, area, cell);
  const K = knobs;
  let P = place, hour = 12, rain = 0, dark = 0;

  // ---- destinations
  const nodeOf = (x, z) => { const key = `n${Math.floor(x / 7)}_${Math.floor(z / 7)}`; return key; };
  const nodeCell = new Map();
  const node = (x, z) => { const key = nodeOf(x, z); if (!nodeCell.has(key)) nodeCell.set(key, nav.snap(x, z)); return key; };
  // seats -> slots (benches hold several people side by side)
  const slots = [];
  for (const s of seats) {
    const n = Math.max(1, Math.floor((s.width || 0.5) / 0.56)), fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = fz, rz = -fx;
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 0.58, x = s.x + rx * o, z = s.z + rz * o;
      const ax = x + fx * 0.42, az = z + fz * 0.42; /* where you stand before sitting down */
      slots.push({ x, z, y: s.y ?? heightAt(s.x, s.z) + SEAT_H, yaw: s.yaw, kind: s.kind || 'bench', table: s.table ?? null, covered: !!s.covered, ax, az, node: node(ax, az), taken: null, bench: slots.length - i });
    }
  }
  const tables = new Map(); slots.forEach((s, i) => { if (s.table != null) { if (!tables.has(s.table)) tables.set(s.table, []); tables.get(s.table).push(i); } });
  const looks = [], grounds = [], meets = [], doors = [];
  for (const s of spots) {
    const fx = Math.sin(s.yaw || 0), fz = Math.cos(s.yaw || 0);
    if (s.kind === 'window' || s.kind === 'stall') {
      const n = s.kind === 'stall' ? 3 : 2, w = s.width || 2;
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * (w / n), x = s.x + fz * o + fx * (s.kind === 'stall' ? 0.75 : 0.85), z = s.z - fx * o + fz * (s.kind === 'stall' ? 0.75 : 0.85);
        looks.push({ x, z, yaw: (s.yaw || 0) + Math.PI, kind: s.kind, node: node(x, z), taken: null }); }
    } else if (s.kind === 'ground') grounds.push({ x: s.x, z: s.z, yaw: s.yaw || 0, node: node(s.x, s.z), taken: null });
    else if (s.kind === 'meet') meets.push({ x: s.x, z: s.z, node: node(s.x, s.z), group: null });
    else if (s.kind === 'door') doors.push({ x: s.x + fx * 0.5, z: s.z + fz * 0.5, yaw: s.yaw || 0, node: node(s.x + fx * 0.5, s.z + fz * 0.5), kind: 'door' });
  }
  // meeting places in open ground, if the host gave none
  if (!meets.length) {
    const tmp = [0, 0, 0];
    for (let t = 0; t < 4000 && meets.length < 40; t++) {
      const i = Math.floor(rng() * nav.N); if (!nav.cost[i] || nav.cost[i] > 1 || nav.wall[i] < 2.6) continue;
      const [x, z] = nav.centre(i); if (meets.some(m => Math.hypot(m.x - x, m.z - z) < 7)) continue;
      meets.push({ x, z, node: node(x, z), group: null });
    }
  }
  // portals where the walkable ground meets the edge of the area, plus doors
  const portals = [...doors];
  {
    const { nx, nz } = nav, edge = [];
    for (let i = 0; i < nx; i++) edge.push(i, (nz - 1) * nx + (nx - 1 - i)); for (let i = 0; i < nz; i++) edge.push(i * nx + nx - 1, (nz - 1 - i) * nx);
    const runs = []; let cur = null;
    for (const i of edge) { if (nav.cost[i] === 1) { if (!cur) runs.push(cur = []); cur.push(i); if (cur.length > 8) cur = null; } else cur = null; }
    for (const r of runs) { if (r.length < 2) continue; const [x, z] = nav.centre(r[r.length >> 1]); const yaw = Math.atan2(area.x - x, area.z - z); portals.push({ x, z, yaw, node: node(x, z), kind: 'edge' }); }
  }
  // waypoints for strolling: open, well-spread cells
  const ways = [];
  for (let t = 0; t < 4000 && ways.length < 36; t++) {
    const i = Math.floor(rng() * nav.N); if (!nav.cost[i] || nav.cost[i] > 1 || nav.wall[i] < 1.2) continue;
    const [x, z] = nav.centre(i); if (ways.some(w => Math.hypot(w.x - x, w.z - z) < 9)) continue; ways.push({ x, z, node: node(x, z) });
  }
  // places to wait: near walls, facing out
  const waits = [];
  for (let t = 0; t < 6000 && waits.length < 40; t++) {
    const i = Math.floor(rng() * nav.N); if (nav.cost[i] !== 1 || nav.wall[i] < 0.9 || nav.wall[i] > 1.6) continue;
    const [x, z] = nav.centre(i), g = nav.wallAt(x, z, [0, 0, 0]); if (waits.some(w => Math.hypot(w.x - x, w.z - z) < 4)) continue;
    waits.push({ x, z, yaw: Math.atan2(g[1], g[2]), node: node(x, z), taken: null });
  }

  // ---- agents
  const agents = [], cyclists = [];
  let nextId = 1;
  const groups = [];
  const LOCO = -1; /* walking: stroll and walk mixed by speed */

  function makeAgent(x, z, opts = {}) {
    const a = { id: nextId++, x, z, y: heightAt(x, z), vx: 0, vz: 0, yaw: opts.yaw ?? rng() * TAU, speed: 0, alive: true, cyclist: false,
      state: 'walk', goal: null, plan: [], timer: 0, stuck: 0, stuckX: x, stuckZ: z, slot: null, group: null, leader: opts.leader || null, followers: [], side: 0,
      clip: CLIP.stand, phase: rng(), prev: CLIP.stand, prevPhase: 0, w: 0, fade: 0.4, still: 0,
      headYaw: 0, headPitch: 0, lookYaw: 0, lookPitch: 0, lookT: rng() * 3, lookAt: null, settle: null, roll: 0,
      umbrella: false, wantsUmbrella: false, onPhone: false, seed: rng(), r: 0.24, locoMix: 0.5, mixMode: false, hx: 0, hz: 1, los: false, losT: 0, ax2: 0, az2: 0,
      // every field people.js adds, declared up front so all people share one object shape (fast property access in these loops)
      tpl: 0, scale: 1, girth: 1, pref: 1.3, child: false, girl: false, elder: false, bikeScale: 1, cw: -1, cs: -1, gaitStyle: 0, mask: 0, sleeveI: 0, legI: 0,
      cols: null, style: 0, umbrellaCol: null, parasol: false, bikeCol: 0, sun: 1, lod: -1, plantL: false, plantR: false, footL: 0, footR: 0,
      sw: null, hs: null, fs: null, wheel: 0, steer: 0, route: null, seg: 0, lane: 0, hold: false, strolling: false,
      // the host's per-person attributes (people.setAttributes; ATTRIBUTES.md): neutral defaults change nothing
      tint: 0x808080, wetness: 0, snow: 0, attention: 1, lodForce: -1, born: 0 };
    a.hx = Math.sin(a.yaw); a.hz = Math.cos(a.yaw);
    onSpawn(a, opts); /* people.js gives the body, dress, preferred speed and walking style (a.tpl, a.scale, a.pref, a.cw, a.cs …) */
    if (a.cw < 0) { a.cw = CLIP.walk; a.cs = CLIP.stroll; }
    a.r = 0.2 + 0.05 * a.scale * (a.child ? 0.7 : 1) + 0.04 * (a.girth - 1);
    agents.push(a); return a;
  }

  function kill(a) { a.alive = false; releaseAll(a); for (const f of a.followers) { f.leader = null; f.plan = [{ kind: 'portal' }]; if (f.state !== 'act') nextGoal(f); } onDespawn?.(a); }
  function releaseAll(a) {
    if (a.slot) { a.slot.taken = null; a.slot = null; }
    if (a.group) { const g = a.group; g.members.splice(g.members.indexOf(a), 1); a.group = null; if (!g.members.length) { if (g.meet) g.meet.group = null; groups.splice(groups.indexOf(g), 1); } }
  }

  // ---- choosing what to do next
  function weights() {
    const w = { ...(activities[P.kind] || activities.square) }, night = hour < 6 || hour > 21.5;
    w.sit = (w.sit || 0) * K.sitting * (1 - 0.85 * rain); w.browse = (w.browse || 0) * K.browsing * (night ? 0.25 : 1); w.talk = (w.talk || 0) * K.talking * (1 - 0.6 * rain) * (night ? 1.4 : 1);
    w.wait = (w.wait || 0.05) * (1 + 3 * K.phoneUse); w.sitGround = (w.sitGround || 0) * (1 - rain) * K.sitting;
    w.through = (w.through || 0.1) * (1 + rain); return w;
  }
  function planFor(a) {
    const n = 1 + Math.floor(rng() * 3), plan = [], w = weights();
    for (let i = 0; i < n; i++) { const k = pickW(rng, w); if (k === 'through') break; plan.push({ kind: k }); }
    plan.push({ kind: 'portal' }); return plan;
  }
  const free = list => { const f = list.filter(s => !s.taken); return f.length ? f : null; };
  const near = (list, a, k = 4) => { list.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z)); return list[Math.floor(rng() * Math.min(k, list.length))]; };
  const sharedTable = (n) => { for (const ids of [...tables.values()].sort(() => rng() - 0.5)) { const fr = ids.filter(i => !slots[i].taken); if (fr.length >= n) return fr.map(i => slots[i]); } return null; };

  // turn a plan item into a concrete goal; returns false if there is nowhere to do it
  function goalFor(a, item) {
    const party = 1 + a.followers.length;
    switch (item.kind) {
      case 'sit': {
        let s = null;
        if (party > 1) { const t = sharedTable(party); if (t) s = t[0]; }
        if (!s) { const f = free(slots.filter(s => (rain < 0.15 || s.covered) && (party === 1 || slotNeighbours(s, party - 1)))); if (!f) return false; s = near(f, a, 6); }
        s.taken = a; a.slot = s; return { x: s.ax, z: s.az, yaw: s.yaw, node: s.node, kind: 'seat', ref: s, r: 0.3 };
      }
      case 'browse': { const f = free(looks); if (!f) return false; const s = near(f, a, 6); s.taken = a; a.slot = s; return { x: s.x, z: s.z, yaw: s.yaw, node: s.node, kind: 'look', ref: s, r: 0.35 }; }
      case 'sitGround': { const f = free(grounds); if (!f) return false; const s = near(f, a, 8); s.taken = a; a.slot = s; return { x: s.x, z: s.z, yaw: s.yaw + (rng() - 0.5) * 0.6, node: s.node, kind: 'ground', ref: s, r: 0.4 }; }
      case 'talk': {
        let g = groups.find(g => g.members.length + party <= 5 && g.open && Math.hypot(g.x - a.x, g.z - a.z) < 45);
        if (!g) { const f = meets.filter(m => !m.group); if (!f.length) return false; const m = near(f, a, 5); g = { x: m.x + (rng() - 0.5) * 2, z: m.z + (rng() - 0.5) * 2, members: [], open: true, speaker: null, tSpeak: 0, meet: m, rot: rng() * TAU }; m.group = g; groups.push(g); }
        a.group = g; g.members.push(a); return { x: g.x, z: g.z, yaw: 0, node: g.meet.node, kind: 'talk', ref: g, r: 0.25 };
      }
      case 'wait': {
        if (party > 1) return goalFor(a, { kind: 'talk' }); /* a pair that stops, talks */
        const f = free(waits); if (!f) return false; const s = near(f, a, 6); s.taken = a; a.slot = s; return { x: s.x, z: s.z, yaw: s.yaw, node: s.node, kind: 'wait', ref: s, r: 0.4 };
      }
      case 'stroll': { if (!ways.length) return false; const s = pickFocus(ways); return { x: s.x, z: s.z, node: s.node, kind: 'stroll', r: 1.6 }; }
      case 'portal': {
        let list = portals.filter(p => Math.hypot(p.x - a.x, p.z - a.z) > 12); if (!list.length) list = portals;
        const p = list[Math.floor(rng() * list.length)]; return { x: p.x, z: p.z, node: p.node, kind: 'portal', r: 1.0 };
      }
    }
    return false;
  }
  // places near the focus of the scene are chosen more often (a market draws people to its stalls)
  function pickFocus(list) {
    if (!F) return list[Math.floor(rng() * list.length)];
    let tot = 0; const w = list.map(p => { const d = Math.hypot(p.x - F.x, p.z - F.z) / F.r, v = Math.exp(-d * d / 2) + 0.12; tot += v; return v; });
    let r = rng() * tot; for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; } return list[list.length - 1];
  }
  let F = focus;
  function slotNeighbours(s, n) { let c = 0; for (const o of slots) if (o !== s && !o.taken && o.bench === s.bench && Math.hypot(o.x - s.x, o.z - s.z) < 0.6 * (n + 0.5)) c++; return c >= n; }

  function nextGoal(a) {
    releaseAll(a);
    for (let tries = 0; tries < 4; tries++) {
      if (!a.plan.length) a.plan = [{ kind: 'portal' }];
      const item = a.plan.shift(), g = goalFor(a, item);
      if (g) { a.goal = g; a.state = 'walk'; a.stuck = 0; a.stuckX = a.x; a.stuckZ = a.z; a.strolling = item.kind === 'stroll'; return; }
    }
    a.goal = goalFor(a, { kind: 'portal' }); a.state = 'walk';
  }

  // ---- arriving and doing
  const stillClip = a => {
    const k = a.goal?.kind;
    if (k === 'seat') return CLIP.sit;
    if (k === 'ground') return CLIP.sitGround;
    if (a.umbrella) return CLIP.standU;
    if (k === 'look') return CLIP.browse;
    if (k === 'talk') return a.group && a.group.speaker === a ? CLIP.talk : CLIP.stand;
    if (a.onPhone) return CLIP.phone;
    return CLIP.stand;
  };
  function arrive(a) {
    const k = a.goal.kind;
    if (k === 'portal') return kill(a);
    if (k === 'stroll') { a.timer = 0; return nextGoal(a); }
    const linger = K.lingering * (0.5 + rng());
    a.timer = { seat: a.slot?.kind === 'chair' ? 160 : 70, ground: 240, look: 14, talk: 70, wait: 18 }[k] * linger;
    a.onPhone = k === 'wait' && rng() < 0.35 + K.phoneUse * 2;
    a.state = 'act';
    if (k === 'seat' || k === 'ground') {
      const s = a.goal.ref, tx = k === 'seat' ? s.x : a.goal.x, tz = k === 'seat' ? s.z : a.goal.z;
      a.settle = { t: 0, dur: k === 'seat' ? 1.1 : 1.6, x0: a.x, z0: a.z, x1: tx, z1: tz, yaw0: a.yaw, yaw1: a.goal.yaw, up: false };
    } else a.settle = { t: 0, dur: 0.6, x0: a.x, z0: a.z, x1: a.x, z1: a.z, yaw0: a.yaw, yaw1: k === 'talk' ? Math.atan2(a.goal.ref.x - a.x, a.goal.ref.z - a.z) : a.goal.yaw ?? a.yaw, up: false };
    a.vx = a.vz = 0;
  }
  function rise(a) {
    const k = a.goal.kind;
    if (k === 'seat' || k === 'ground') {
      const s = a.goal.ref, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      a.settle = { t: 0, dur: k === 'seat' ? 1.0 : 1.5, x0: a.x, z0: a.z, x1: a.x + fx * 0.45, z1: a.z + fz * 0.45, yaw0: a.yaw, yaw1: a.yaw, up: true };
      a.state = 'rise';
    } else { nextGoal(a); }
  }

  // ---- spawning
  function spawnAt(p, opts = {}) {
    const x = p.x + (rng() - 0.5) * 1.2, z = p.z + (rng() - 0.5) * 1.2; if (!nav.ok(x, z)) return null;
    const a = makeAgent(x, z, { yaw: p.yaw, ...opts });
    a.plan = planFor(a);
    // companions: couples, friends, a parent with children
    if (!opts.alone && rng() < K.pairs) {
      const kids = rng() < K.children * 3 ? 1 + (rng() < 0.4 ? 1 : 0) : 0, n = kids || (rng() < 0.18 ? 2 : 1);
      for (let i = 0; i < n; i++) {
        const f = makeAgent(x + (rng() - 0.5), z + (rng() - 0.5), { yaw: p.yaw, leader: a, child: kids > 0, partnerOf: a });
        f.side = i === 0 ? (rng() < 0.5 ? 1 : -1) : -a.followers[0].side; f.state = 'follow'; a.followers.push(f);
      }
    }
    nextGoal(a); return a;
  }
  function spawnCyclist() {
    if (!rides.length) return;
    const r = rides[Math.floor(rng() * rides.length)], rev = rng() < 0.5, pts = rev ? [...r.points].reverse() : r.points;
    const a = makeAgent(pts[0][0], pts[0][1], { cyclist: true, alone: true });
    a.cyclist = true; a.route = pts; a.seg = 0; a.r = 0.5; a.state = 'ride'; a.clip = CLIP.cycle; a.prev = CLIP.cycle;
    const keepLeft = !!P.keepLeft; a.lane = (keepLeft ? -1 : 1) * ((r.width || 4) / 2 - 0.8 - rng() * 0.5);
    a.pref = 3.8 + rng() * 1.6; a.speed = a.pref * 0.8; a.wheel = 0;
    const [x1, z1] = pts[1]; a.yaw = Math.atan2(x1 - a.x, z1 - a.z);
    cyclists.push(a);
  }

  // Fill the place with people already in the middle of their day: seated, browsing, talking, walking.
  function populate(n) {
    for (let i = 0; i < n && agents.length < K.maxPeople; i++) {
      const w = weights(); const kind = pickW(rng, { ...w, walk: (w.through || 0.2) + (w.stroll || 0) });
      const p = ways.length && kind !== 'walk' ? null : null;
      const nearF = F && rng() < 0.8, g1 = rng(), g2 = rng(), rr = F ? F.r * Math.sqrt(-2 * Math.log(g1 + 1e-6)) * 0.8 : 0;
      const i0 = nearF ? nav.snap(F.x + Math.cos(g2 * TAU) * rr, F.z + Math.sin(g2 * TAU) * rr, 20) : nav.snap(area.x + (rng() - 0.5) * area.size, area.z + (rng() - 0.5) * area.size, 20); if (i0 < 0) continue;
      const [x, z] = nav.centre(i0); if (nav.cost[i0] > 1) continue;
      const a = spawnAt({ x, z, yaw: rng() * TAU }, {});
      if (!a) continue;
      if (kind !== 'walk' && kind !== 'through' && kind !== 'stroll') { a.plan.unshift({ kind }); nextGoal(a); }
      // place the party at its goal at once if it has a place to be
      if (a.goal && a.goal.kind !== 'portal' && a.goal.kind !== 'stroll' && rng() < 0.8) {
        const party = [a, ...a.followers];
        for (const m of party) { const off = m === a ? 0 : m.side * 0.6; m.x = a.goal.x + Math.cos(a.goal.yaw || 0) * off; m.z = a.goal.z - Math.sin(a.goal.yaw || 0) * off; if (!nav.ok(m.x, m.z)) { m.x = a.goal.x; m.z = a.goal.z; } }
        arrive(a); a.settle.t = a.settle.dur; a.timer *= rng();
        for (const f of a.followers) { companionStop(f, a); if (f.state === 'act' && f.settle) f.settle.t = f.settle.dur; }
      } else { const t = rng(); for (const m of [a, ...a.followers]) { m.phase = t; } }
    }
  }

  // a companion stops where their leader stops
  function companionStop(f, a) {
    const k = a.goal.kind;
    if (k === 'seat') {
      let s = null; const t = a.slot.table;
      if (t != null) s = (tables.get(t) || []).map(i => slots[i]).find(o => !o.taken);
      if (!s) s = slots.filter(o => !o.taken && o.bench === a.slot.bench).sort((p, q) => Math.hypot(p.x - a.slot.x, p.z - a.slot.z) - Math.hypot(q.x - a.slot.x, q.z - a.slot.z))[0];
      if (s && Math.hypot(s.x - a.slot.x, s.z - a.slot.z) < 2.5) { s.taken = f; f.slot = s; f.goal = { x: s.ax, z: s.az, yaw: s.yaw, node: s.node, kind: 'seat', ref: s, r: 0.3 }; f.state = 'walk'; return; }
      f.goal = { x: a.goal.x + Math.cos(a.goal.yaw) * f.side * 0.7, z: a.goal.z - Math.sin(a.goal.yaw) * f.side * 0.7, yaw: a.goal.yaw + Math.PI, kind: 'wait', r: 0.4 }; f.state = 'walk'; return;
    }
    if (k === 'talk') { const g = a.group; f.group = g; g.members.push(f); f.goal = { x: g.x, z: g.z, kind: 'talk', ref: g, r: 0.25 }; f.state = 'walk'; return; }
    const yaw = a.goal.yaw ?? a.yaw, ox = Math.cos(yaw) * f.side * 0.65, oz = -Math.sin(yaw) * f.side * 0.65;
    f.goal = { x: a.goal.x + ox, z: a.goal.z + oz, yaw, kind: k === 'ground' ? 'ground' : k === 'look' ? 'look' : 'wait', ref: k === 'ground' ? { x: a.goal.x + ox, z: a.goal.z + oz } : null, r: 0.3 };
    f.state = 'walk';
  }

  // ---- per-frame
  const grid = { cell: 2, nx: Math.ceil(area.size / 2), head: null, next: new Int32Array(2048), list: [] };
  grid.head = new Int32Array(grid.nx * grid.nx);
  const gx = x => clamp(Math.floor((x - nav.x0) / grid.cell), 0, grid.nx - 1), gz = z => clamp(Math.floor((z - nav.z0) / grid.cell), 0, grid.nx - 1);
  function buildGrid() {
    grid.head.fill(-1); const L = grid.list; L.length = 0;
    for (const a of agents) if (a.alive) L.push(a);
    if (grid.next.length < L.length) grid.next = new Int32Array(L.length * 2);
    for (let i = 0; i < L.length; i++) { const c = gz(L[i].z) * grid.nx + gx(L[i].x); grid.next[i] = grid.head[c]; grid.head[c] = i; }
  }
  const tmp2 = [0, 0], wl = [0, 0, 0];
  let spawnAcc = 0, cycAcc = 0, cpuMs = 0; const parts = { grid: 0, agents: 0, spawn: 0, fields: 0 };

  let camX = 1e9, camZ = 1e9, camOn = false, frameNo = 0;
  function steer(a, dt, tx, tz, want, ignore) {
    // desired direction: straight when close and clear, else the flow field
    let dx = tx - a.x, dz = tz - a.z; const dist = Math.hypot(dx, dz);
    if (dist > 0.01) { dx /= dist; dz /= dist; }
    // line of sight to a near goal, re-checked a few times a second
    if (dist < 7) { a.losT -= dt; if (a.losT <= 0) { a.los = nav.los(a.x, a.z, tx, tz); a.losT = 0.3; } } else { a.los = false; a.losT = 0; }
    if (a.goal?.node && dist > 1.2 && !(dist < 7 && a.los)) {
      const f = nav.field(a.goal.node, nodeCell.get(a.goal.node));
      if (f && nav.flow(f, a.x, a.z, tmp2)) { const nd = Math.hypot(nav.centre(f.target)[0] - a.x, nav.centre(f.target)[1] - a.z); if (nd > 1.5) { dx = tmp2[0]; dz = tmp2[1]; } }
    }
    let sp = want * clamp(0.35 + dist / 2.2, 0, 1);
    let fx = (dx * sp - a.vx) / 0.45, fz = (dz * sp - a.vz) / 0.45;
    // walls and people: re-evaluated every other frame (staggered), applied every frame
    if ((frameNo + a.id) & 1) { fx += a.ax2; fz += a.az2; return finish(a, dt, fx, fz, want, dist); }
    const fx0 = fx, fz0 = fz;
    // walls: push out of the last 0.55 m
    nav.wallAt(a.x, a.z, wl); if (wl[0] < 0.6) { const k = (0.6 - wl[0]) * 7; fx += wl[1] * k; fz += wl[2] * k; }
    // people: separation and time-to-collision avoidance
    const ps = K.personalSpace, cx0 = gx(a.x - 3.5), cx1 = gx(a.x + 3.5), cz0 = gz(a.z - 3.5), cz1 = gz(a.z + 3.5), L = grid.list;
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) for (let j = grid.head[cz * grid.nx + cx]; j >= 0; j = grid.next[j]) {
      const b = L[j]; if (b === a) continue;
      const px = b.x - a.x, pz = b.z - a.z, d2 = px * px + pz * pz; if (d2 > 12.25) continue;
      const mate = b === ignore || b.leader === a || a.leader === b || (a.leader && b.leader === a.leader);
      const rs = a.r + b.r + (mate ? 0.02 : 0.12 * ps), d = Math.sqrt(d2) || 1e-3;
      if (d < rs) { const k = (rs - d) / d * 9; fx -= px * k; fz -= pz * k; }
      if (mate || (b.state === 'act' && b.goal?.kind === 'seat')) continue;
      const rvx = a.vx - b.vx, rvz = a.vz - b.vz, aa = rvx * rvx + rvz * rvz, bb = px * rvx + pz * rvz, R = rs + 0.15 * ps, c = d2 - R * R, disc = bb * bb - aa * c;
      if (bb <= 0 || disc <= 0 || aa < 1e-4) continue;
      const tau = (bb - Math.sqrt(disc)) / aa; if (tau <= 0 || tau > 3.2) continue;
      // away from where we would meet
      let nx = -(px - rvx * tau), nz = -(pz - rvz * tau); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const k = Math.min(3.5, (3.2 - tau) / (tau + 0.4)) * 1.4 * ps; fx += nx * k; fz += nz * k;
    }
    // a camera at eye height is someone standing there: people step round it
    if (camOn) { const px = camX - a.x, pz = camZ - a.z, d2 = px * px + pz * pz, room = K.cameraRoom ?? 0.8, reach = 3 + room; if (d2 < reach * reach) { const d = Math.sqrt(d2) || 1e-3, rs = a.r + room;
      if (d < rs) { const k = (rs - d) / d * 9; fx -= px * k; fz -= pz * k; }
      const bb = -(px * a.vx + pz * a.vz); if (bb < 0) { const along = -bb / Math.max(a.speed, 0.1), lat = Math.abs(px * a.vz - pz * a.vx) / Math.max(a.speed, 0.1);
        if (lat < rs + 0.35 && along < reach) { const sx = -a.vz, sz = a.vx, sgn = (px * sx + pz * sz) > 0 ? -1 : 1, k = (reach - along) * 0.9; fx += sx / Math.max(a.speed, 0.1) * sgn * k; fz += sz / Math.max(a.speed, 0.1) * sgn * k; } } } }
    a.ax2 = fx - fx0; a.az2 = fz - fz0;
    return finish(a, dt, fx, fz, want, dist);
  }
  function finish(a, dt, fx, fz, want, dist) {
    const fl = Math.hypot(fx, fz), fmax = 3.2; if (fl > fmax) { fx *= fmax / fl; fz *= fmax / fl; }
    a.vx += fx * dt; a.vz += fz * dt;
    const v = Math.hypot(a.vx, a.vz), vmax = Math.max(want, 0.3) * 1.3; if (v > vmax) { a.vx *= vmax / v; a.vz *= vmax / v; }
    move(a, dt);
    return dist;
  }
  // Walkers move where they face (root motion): the steered velocity turns the heading (about the planted foot, which keeps
  // its own heading), and only its forward part moves the body, so a foot on the ground never slides sideways.
  function move(a, dt) {
    const v = Math.hypot(a.vx, a.vz);
    if (v > 0.05) {
      const kh = 1 - Math.exp(-dt / 0.2); a.hx += (a.vx / v - a.hx) * kh; a.hz += (a.vz / v - a.hz) * kh;
      const rate = (2.0 + 2.5 * Math.max(0, 1 - v)) * dt, dy = clamp(angDiff(a.yaw, Math.atan2(a.hx, a.hz)), -rate, rate);
      const f = plantedFoot ? plantedFoot(a, Math.abs(dy) > 1e-4) : null;
      if (f) { const rx = a.x - f[0], rz = a.z - f[2], c = Math.cos(dy), s = Math.sin(dy), nx = f[0] + rx * c + rz * s, nz = f[2] + rz * c - rx * s; if (nav.ok(nx, nz)) { a.x = nx; a.z = nz; } }
      if (a.plantL) a.footL = clamp((a.footL || 0) - dy, -0.7, 0.7); if (a.plantR) a.footR = clamp((a.footR || 0) - dy, -0.7, 0.7);
      a.yaw += dy;
      const sx = Math.sin(a.yaw), sz = Math.cos(a.yaw), fwd = Math.max(0, a.vx * sx + a.vz * sz), lat = a.vx * sz - a.vz * sx;
      // a little sidestep survives when pressed (crowds), most of it becomes turning
      a.vx = sx * fwd + sz * lat * 0.12; a.vz = sz * fwd - sx * lat * 0.12;
    }
    const kd = Math.exp(-dt / 0.09); if (!a.plantL) a.footL = (a.footL || 0) * kd; if (!a.plantR) a.footR = (a.footR || 0) * kd;
    const nx = a.x + a.vx * dt, nz = a.z + a.vz * dt;
    if (nav.ok(nx, nz)) { a.x = nx; a.z = nz; }
    else if (nav.ok(nx, a.z)) { a.x = nx; a.vz *= 0.3; }
    else if (nav.ok(a.x, nz)) { a.z = nz; a.vx *= 0.3; }
    else { a.vx *= 0.2; a.vz *= 0.2; }
    a.speed = Math.hypot(a.vx, a.vz);
  }

  function setClip(a, clip, fade = 0.4) {
    if (clip === a.clip) return;
    const loco = CLIPS[clip].loco && CLIPS[a.clip].loco;
    a.prev = a.clip; a.prevPhase = a.phase; a.w = 1; a.fade = fade;
    a.clip = clip; a.phase = loco ? a.phase : (CLIPS[clip].loco ? (a.phase > 0.5 ? 0.5 : 0) : rng());
  }
  function animate(a, dt, mot) {
    const c = CLIPS[a.clip], cp = CLIPS[a.prev];
    // loco clips advance with the distance walked (feet stay planted); others with time
    const fwd = a.cyclist ? a.speed : Math.max(0, a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw));
    const adv = (ci, ph) => { const C = CLIPS[ci]; if (C.loco) { const g = gait(a.tpl, ci); return ph + fwd * dt / (g.S * a.scale); } return ph + dt * mot / C.T; };
    if (a.mixMode) { /* one phase for both: the stride is the blend of the two strides */
      const S = gait(a.tpl, a.cs).S + (gait(a.tpl, a.cw).S - gait(a.tpl, a.cs).S) * a.locoMix;
      a.phase = (a.phase + fwd * dt / (S * a.scale)) % 1; a.prevPhase = a.phase; return;
    }
    a.phase = adv(a.clip, a.phase) % 1; a.prevPhase = adv(a.prev, a.prevPhase) % 1;
    if (a.w > 0) a.w = Math.max(0, a.w - dt / a.fade);
  }

  function look(a, dt, cam) {
    a.lookT -= dt;
    if (a.lookT <= 0) {
      a.lookT = 1.5 + rng() * 4;
      a.lookYaw = 0; a.lookPitch = 0; a.lookAt = null;
      const k = a.goal?.kind, la = K.lookAround;
      if (a.state === 'act' && k === 'talk' && a.group) { const g = a.group, s = g.speaker && g.speaker !== a ? g.speaker : g.members[Math.floor(rng() * g.members.length)]; if (s !== a) a.lookAt = s; }
      else if (a.state === 'act' && k === 'look') a.lookPitch = 0.15 + rng() * 0.2;
      else if (a.onPhone && a.state === 'act') a.lookPitch = 0.05;
      else if (rng() < la * 0.7) {
        const dcam = Math.hypot(cam.x - a.x, cam.z - a.z);
        if (dcam < 14 && rng() < K.camAware * a.attention) a.lookAt = { x: cam.x, z: cam.z, y: cam.y };
        else if (a.leader && rng() < 0.6) a.lookAt = a.leader;
        else if (a.followers.length && rng() < 0.5) a.lookAt = a.followers[0];
        else { a.lookYaw = (rng() - 0.5) * 1.6 * la; a.lookPitch = (rng() - 0.5) * 0.2; }
      }
    }
    let ty = a.lookYaw, tp = a.lookPitch;
    if (a.lookAt) {
      const L = a.lookAt, yw = Math.atan2(L.x - a.x, L.z - a.z); ty = angDiff(a.yaw, yw);
      if (Math.abs(ty) > 1.4) { ty = 0; a.lookAt = null; }
      if (L.y != null && L.alive === undefined) tp = -Math.atan2(L.y - (a.y + 1.6 * a.scale), Math.hypot(L.x - a.x, L.z - a.z)) * 0.7;
    }
    const kk = 1 - Math.exp(-dt * 4.5);
    a.headYaw += (clamp(ty, -1.2, 1.2) - a.headYaw) * kk; a.headPitch += (clamp(tp, -0.35, 0.5) - a.headPitch) * kk;
  }

  function updateAgent(a, dt, mot, cam) {
    if (!a.alive) return;
    if (a.hold) { animate(a, dt, mot); return; }
    const want = a.pref * K.walkSpeed * (a.strolling ? 0.82 : 1) * (1 + 0.15 * rain);
    // umbrellas follow the rain
    if (a.wantsUmbrella && rain > 0.15) a.umbrella = true; else if (rain < 0.05) a.umbrella = false;
    if (a.state === 'follow') {
      const L = a.leader;
      if (!L || !L.alive) { a.leader = null; a.plan = [{ kind: 'portal' }]; nextGoal(a); return; }
      if (L.state === 'act' || (L.state === 'walk' && L.goal && Math.hypot(L.goal.x - L.x, L.goal.z - L.z) < 2.5 && L.goal.kind !== 'portal' && L.goal.kind !== 'stroll')) {
        if (L.state === 'act') { companionStop(a, L); }
      }
      if (a.state === 'follow') {
        const sp = Math.max(L.speed, 0.01), hx = sp > 0.2 ? L.vx / sp : Math.sin(L.yaw), hz = sp > 0.2 ? L.vz / sp : Math.cos(L.yaw);
        const tx = L.x + hz * a.side * 0.62 - hx * (a.child ? 0.15 : 0.05), tz = L.z - hx * a.side * 0.62 - hz * (a.child ? 0.15 : 0.05);
        const ex = tx - a.x, ez = tz - a.z, dist = Math.hypot(ex, ez);
        const w = Math.min(L.speed + dist * 1.1, want * 1.35);
        steer(a, dt, tx + hx * 0.8, tz + hz * 0.8, Math.max(w, dist > 0.3 ? 0.4 : 0), L);
      }
    } else if (a.state === 'walk') {
      if (a.leader && a.leader.alive && a.leader.state !== 'act' && a.goal?.kind !== 'seat' && a.goal?.kind !== 'talk' && a.goal?.kind !== 'ground' && a.goal?.kind !== 'look' && a.goal?.kind !== 'wait') { a.state = 'follow'; return; }
      const g = a.goal, dist = steer(a, dt, g.x, g.z, want, null);
      if (g.kind === 'talk') { const slot = groupSlot(a); g.x = slot[0]; g.z = slot[1]; }
      if (dist < g.r) arrive(a);
      a.stuck += dt; if (a.stuck > 6) { if (Math.hypot(a.x - a.stuckX, a.z - a.stuckZ) < 0.6) { a.plan.unshift({ kind: 'stroll' }); nextGoal(a); } a.stuck = 0; a.stuckX = a.x; a.stuckZ = a.z; }
    } else if (a.state === 'act' || a.state === 'rise') {
      const s = a.settle;
      if (s && s.t < s.dur) {
        s.t = Math.min(s.dur, s.t + dt); const u = s.t / s.dur, e = u * u * (3 - 2 * u);
        a.x = s.x0 + (s.x1 - s.x0) * e; a.z = s.z0 + (s.z1 - s.z0) * e; a.yaw = s.yaw0 + angDiff(s.yaw0, s.yaw1) * Math.min(1, u * 1.6);
        a.vx = a.vz = 0; a.speed = 0;
      } else if (a.state === 'rise') { a.settle = null; nextGoal(a); if (a.leader?.alive) a.state = 'follow'; }
      else {
        if (a.goal.kind === 'talk') {
          const slot = groupSlot(a), ex = slot[0] - a.x, ez = slot[1] - a.z;
          if (Math.hypot(ex, ez) > 0.25) { a.x += ex * Math.min(1, dt * 1.5); a.z += ez * Math.min(1, dt * 1.5); }
          const yw = Math.atan2(a.group.x - a.x, a.group.z - a.z); a.yaw += angDiff(a.yaw, yw) * Math.min(1, dt * 3);
        }
        // a leader's companions leave with them
        const lead = !a.leader || !a.leader.alive;
        if (lead) { a.timer -= dt * mot; if (a.timer <= 0) { rise(a); for (const f of a.followers) if (f.state === 'act') rise(f); } }
        else if (a.leader.state === 'walk' || a.leader.state === 'follow') rise(a);
      }
    }
    if (a.state === 'walk' || a.state === 'follow') {
      a.still = a.speed < 0.22 ? a.still + dt : 0;
    }
    // clip
    let clip;
    const fwd = Math.max(0, a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw));
    a.locoMix += (clamp((fwd - 0.82) / 0.5, 0, 1) - a.locoMix) * Math.min(1, dt * 3);
    if (a.state === 'walk' || a.state === 'follow') clip = a.still > 0.35 ? (a.umbrella ? CLIP.standU : CLIP.stand) : a.umbrella ? CLIP.walkU : LOCO;
    else if (a.state === 'rise') clip = a.umbrella ? CLIP.standU : CLIP.stand;
    else clip = stillClip(a);
    const fade = a.settle && a.settle.t < a.settle.dur ? a.settle.dur * 0.9 : 0.45;
    if (clip === LOCO) {
      if (a.mixMode) { a.clip = a.cw; a.prev = a.cs; a.w = 1 - a.locoMix; a.prevPhase = a.phase; }
      else { setClip(a, a.locoMix > 0.5 ? a.cw : a.cs, fade); if (a.w <= 0) a.mixMode = true; }
    } else {
      if (a.mixMode) { a.mixMode = false; a.clip = a.w > 0.5 ? a.cs : a.cw; a.w = 0; }
      setClip(a, clip, fade);
    }
    animate(a, dt, mot);
    look(a, dt, cam);
    a.y = a.state === 'act' && a.goal?.kind === 'seat' && a.slot ? lerpSeat(a) : heightAt(a.x, a.z);
  }
  function lerpSeat(a) { const g = heightAt(a.x, a.z), s = a.settle, u = s ? Math.min(1, s.t / s.dur) : 1; return g + (a.slot.y - SEAT_H * a.scale - g) * (s && s.up ? 1 - u : u); }

  function groupSlot(a) {
    const g = a.group, n = g.members.length, i = g.members.indexOf(a), r = 0.42 + 0.13 * n;
    const ang = g.rot + i / n * TAU; return [g.x + Math.sin(ang) * r, g.z + Math.cos(ang) * r];
  }
  function updateGroups(dt) {
    for (const g of groups) {
      g.tSpeak -= dt; const here = g.members.filter(m => m.state === 'act');
      if (g.tSpeak <= 0 && here.length) { g.speaker = here[Math.floor(rng() * here.length)]; g.tSpeak = 3 + rng() * 7; for (const m of here) m.lookT = Math.min(m.lookT, 0.3 + rng() * 0.5); }
      g.open = g.members.length < 5;
      // a group with one person left breaks up
      if (g.members.length === 1 && g.members[0].state === 'act' && g.tSpeak < 0.5) g.members[0].timer = Math.min(g.members[0].timer, 2);
    }
  }

  function updateCyclist(a, dt) {
    const pts = a.route; let [x1, z1] = pts[a.seg + 1], [x0, z0] = pts[a.seg];
    let sx = x1 - x0, sz = z1 - z0; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
    const lx = sz, lz = -sx; /* right of travel (keep-right lanes are on +lane) */
    const tx = x1 + lx * a.lane, tz = z1 + lz * a.lane;
    // brake for anyone in the lane ahead
    let want = a.pref;
    const L = grid.list, c0 = gx(a.x + sx * 3.5 - 4), c1 = gx(a.x + sx * 3.5 + 4), r0 = gz(a.z + sz * 3.5 - 4), r1 = gz(a.z + sz * 3.5 + 4);
    for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) for (let j = grid.head[cz * grid.nx + cx]; j >= 0; j = grid.next[j]) {
      const b = L[j]; if (b === a || !b.alive) continue; const px = b.x - a.x, pz = b.z - a.z, ahead = px * sx + pz * sz, side = Math.abs(px * lx + pz * lz);
      if (ahead > 0 && ahead < 7 && side < 1.0) want = Math.min(want, Math.max(0.9, (ahead - 1.5) * 0.9)); }
    a.speed += clamp(want - a.speed, -2.5 * dt, 1.0 * dt);
    let dx = tx - a.x, dz = tz - a.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const ty = Math.atan2(dx, dz), dy = angDiff(a.yaw, ty), rate = clamp(dy, -1.1 * dt, 1.1 * dt);
    a.yaw += rate; const yr = rate / Math.max(dt, 1e-4);
    a.roll += (clamp(Math.atan(a.speed * yr / 9.81), -0.35, 0.35) - a.roll) * Math.min(1, dt * 4);
    a.steer = clamp(yr * 0.25, -0.4, 0.4);
    a.vx = Math.sin(a.yaw) * a.speed; a.vz = Math.cos(a.yaw) * a.speed; a.x += a.vx * dt; a.z += a.vz * dt; a.y = heightAt(a.x, a.z);
    a.wheel = (a.wheel + a.speed * dt / (0.34 * a.bikeScale)) % TAU;
    if (Math.hypot(x1 - a.x, z1 - a.z) < 2.5) { a.seg++; if (a.seg >= pts.length - 1) return kill(a); }
    animate(a, dt, 1);
  }

  function targetCount() {
    const b = busy(P.kind, hour, P.region) * (1 - 0.5 * rain) * (P.region === 'onyro' ? 0.6 : 1);
    return Math.min(K.maxPeople, Math.round(K.density * b * nav.area * (perM2[P.kind] || 0.02)));
  }

  function update(dt, ctx) {
    const t0 = performance.now(); dt = Math.min(dt, 0.1);
    const mot = ctx.motion; dt *= mot;
    if (dt <= 0) return;
    const T0 = performance.now(); frameNo++;
    buildGrid();
    const T1 = performance.now();
    const cam = ctx.camera; camOn = !!cam && cam.y - heightAt(cam.x, cam.z) < 2.4; if (cam) { camX = cam.x; camZ = cam.z; }
    for (const a of agents) a.cyclist ? updateCyclist(a, dt) : updateAgent(a, dt, 1, ctx.camera);
    const T2 = performance.now();
    updateGroups(dt);
    // remove the dead (swap-remove keeps it cheap)
    for (let i = agents.length - 1; i >= 0; i--) if (!agents[i].alive) { agents[i] = agents[agents.length - 1]; agents.pop(); }
    for (let i = cyclists.length - 1; i >= 0; i--) if (!cyclists[i].alive) { cyclists[i] = cyclists[cyclists.length - 1]; cyclists.pop(); }
    // keep the count near the target: new arrivals at edges and doors, early leavers when too many
    const target = targetCount(), walkers = agents.length - cyclists.length;
    spawnAcc += dt * Math.max(0, target - walkers) / 14;
    while (spawnAcc >= 1 && portals.length) { spawnAcc -= 1; spawnAt(portals[Math.floor(rng() * portals.length)]); }
    if (walkers > target * 1.15 + 3 && rng() < dt * 0.5) { const a = agents[Math.floor(rng() * agents.length)]; if (a && !a.cyclist && !a.leader) a.plan = [{ kind: 'portal' }]; }
    cycAcc += dt * K.cyclists * target / 25; while (cycAcc >= 1) { cycAcc -= 1; if (cyclists.length < Math.max(1, K.cyclists * target)) spawnCyclist(); }
    const T3 = performance.now();
    nav.pump(ctx.fieldBudget ?? 2.5);
    const T4 = performance.now(), e = (k, v) => { parts[k] = parts[k] * 0.9 + v * 0.1; };
    e('grid', T1 - T0); e('agents', T2 - T1); e('spawn', T3 - T2); e('fields', T4 - T3);
    cpuMs = cpuMs * 0.9 + (performance.now() - t0) * 0.1;
  }

  return {
    nav, agents, cyclists, groups, slots, looks, grounds, meets, portals, ways,
    update, populate, targetCount, spawnCyclist,
    setPlace(p, h, r) { P = p; hour = h; rain = r; },
    setFocus(f) { F = f; },
    get cpuMs() { return cpuMs; }, parts,
    clear() { for (const a of [...agents]) kill(a); agents.length = 0; nextId = 1; cyclists.length = 0; groups.length = 0; for (const s of [...slots, ...looks, ...grounds, ...waits]) s.taken = null; for (const m of meets) m.group = null; },
    // a person placed and held still (lineups, tests): standing, or any clip
    place(x, z, yaw, opts = {}) { const a = makeAgent(x, z, { yaw, alone: true, ...opts }); a.state = 'act'; a.goal = { kind: 'wait', x, z, yaw, r: 0 }; a.timer = 1e9; a.settle = null; a.yaw = yaw;
      a.clip = a.prev = opts.clip ?? CLIP.stand; a.phase = opts.phase ?? rng(); a.w = 0; a.hold = true; return a; },
    // how the crowd is doing: overlaps between people on foot, stuck walkers, what everyone is doing
    stats() {
      const walk = agents.filter(a => !a.cyclist && (a.state === 'walk' || a.state === 'follow')); let over = 0, pairs = 0;
      for (let i = 0; i < agents.length; i++) for (let j = i + 1; j < agents.length; j++) { const a = agents[i], b = agents[j]; if (a.cyclist || b.cyclist) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 3) { pairs++; if (d < (a.r + b.r) * 0.8) over++; } }
      const doing = {}; for (const a of agents) { const k = a.cyclist ? 'cycling' : a.state === 'act' ? (a.goal?.kind === 'wait' && a.onPhone ? 'phone' : a.goal?.kind) : a.state; doing[k] = (doing[k] || 0) + 1; }
      return { people: agents.length, walking: walk.length, meanSpeed: +(walk.reduce((s, a) => s + a.speed, 0) / Math.max(1, walk.length)).toFixed(2),
        overlapping: over, nearPairs: pairs, slow: walk.filter(a => a.speed < 0.2).length, groups: groups.length, groupSizes: groups.map(g => g.members.length).join(','), doing };
    },
    // warm the flow fields for every destination (tests, or a loading screen)
    warmFields() { for (const [k, c] of nodeCell) nav.field(k, c); nav.pump(1e9); },
  };
}
