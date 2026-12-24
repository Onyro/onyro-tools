// live.js: the lanes engine drawn for the street kit's families (furniture-boundary with engine 'lines', furniture-lane). createFurniture (furniture/index.js) loads it on first use, so nothing
// that only reads the families' knobs and presets (the Library tools, the knob index, the planner) ever pulls three.js or the engine in.
//   buildBoundary(env, P, o)   a wall, a hedge or a fence along o.line, with its gates, gaps and stiles, a hedge or fence on top of a wall, and the tall grass at its foot
//   buildLane(env, P, o)       a lane along o.line with what lines it, gates, a cattle grid, a ford and the verges
//   env { THREE, TSL, renderer?, lodService? (the shared LOD service: hedge cards and tufts become its kinds, the reach of every stone follows its quality and budget), grass? }
//   o   { line, ground (x, z) -> y, lod (0 near .. 2 far: 1 and up is the phone tier), groundColour (TSL fn of world xz) }
// Every return: { group, update(camera, now), setAttributes(name, value, where), parts, stats(), dispose() } (where: { s0, s1 } metres along the item's line, or nothing for all of it)
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Path, createLane } from './lane.js';
import { createWall } from './wall.js';
import { createFence, createGate, createStile } from './fence.js';
import { createVerge } from './verge.js';
import { wallKnobsOf, fenceKnobsOf, hedgeKnobsOf, topOf, laneKnobsOf, vergeKnobsOf, SIDE_STYLES, boundaryPreset } from './map.js';
import boundary from '../boundary.js';
import { lineOf } from '../kit.js';

const tierOf = (o) => ((o.lod ?? 0) >= 1 ? 'phone' : 'desktop');
const flat = () => 0;
const greenGround = () => TSL.vec3(0.3, 0.42, 0.16);
/** a line cut into the pieces between the openings [{ s, width }] (arc length on `path`): a hedge or a fence has no openings of its own */
function cutLine(path, off, s0, s1, openings) {
  const cuts = openings.filter((q) => q.s > s0 && q.s < s1).sort((a, b) => a.s - b.s), out = [];
  let a = s0;
  for (const q of cuts) { if (q.s - q.width / 2 - a > 3) out.push({ s0: a, line: path.offsetLine(off, a, q.s - q.width / 2, 3) }); a = q.s + q.width / 2; }
  if (s1 - a > 3) out.push({ s0: a, line: path.offsetLine(off, a, s1, 3) });
  return out;
}
const bboxOf = (line, pad = 0) => { const lo = [1e18, 1e18], hi = [-1e18, -1e18]; for (const q of line) { lo[0] = Math.min(lo[0], q[0]); hi[0] = Math.max(hi[0], q[0]); lo[1] = Math.min(lo[1], q[1]); hi[1] = Math.max(hi[1], q[1]); } return { x0: lo[0] - pad, z0: lo[1] - pad, size: Math.max(hi[0] - lo[0], hi[1] - lo[1]) + 2 * pad }; };

/** the pieces of one item: each { obj, s0 (metres along the item's line where it starts, for attributes by stretch), type } */
function assemble(env, group, kind, extra) {
  const pieces = [];
  let last = 0;
  const api = {
    kind, group, parts: pieces, ...extra,
    add(obj, type, s0) { group.add(obj.group); pieces.push({ obj, s0, type }); return obj; },
    update(camera, now = performance.now()) {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
      for (const p of pieces) {
        if (p.type === 'wall') p.obj.update(camera);
        else if (p.type === 'verge') p.obj.update(camera, dt);
        else if (p.type === 'fence' || p.type === 'gate') p.obj.update?.(camera, env.renderer ?? undefined);
      }
    },
    setAttributes(name, value, where) {
      for (const p of pieces) {
        if (!p.obj.setAttributes) continue;
        if (where && p.s0 !== undefined && p.type !== 'verge') p.obj.setAttributes(name, value, { s0: (where.s0 ?? -Infinity) - p.s0, s1: (where.s1 ?? Infinity) - p.s0 });
        else p.obj.setAttributes(name, value, p.type === 'verge' ? undefined : where);
      }
    },
    dispose() { for (const p of pieces) p.obj.dispose?.(); group.removeFromParent(); },
  };
  return api;
}

// ---------------------------------------------------------------- the boundary
export function buildBoundary(env, P, o = {}) {
  const heightAt = o.ground ?? flat, tier = tierOf(o), lod = env.lodService ?? null, info = boundary.liveBreaks(P, { line: o.line }), line = info.line;
  const group = new THREE.Group(); group.name = 'boundary-lines';
  const path = new Path(line, { spacing: 0.5, reach: 8 }), api = assemble(env, group, 'boundary', { path, length: path.length, gates: [] });
  const sOf = (b) => path.nearest(b.mid[0], b.mid[1], 12)?.s ?? (b.s0 + b.s1) / 2;
  const cuts = info.breaks.filter((b) => b.type === 'gate' || b.type === 'gap').map((b) => ({ s: sOf(b), width: b.type === 'gate' ? P.gateWidth + 0.6 : b.s1 - b.s0, type: b.type, b }));
  const stiles = info.breaks.filter((b) => b.type === 'stile');
  if (P.kind === 'wall') {
    const w = api.add(createWall(line, { heightAt, kind: 'drystone', tier, lod, knobs: wallKnobsOf(P), openings: cuts.map((c) => ({ x: c.b.mid[0], z: c.b.mid[1], width: c.width })), stiles: stiles.map((b) => ({ x: b.mid[0], z: b.mid[1] })) }), 'wall', 0);
    const top = topOf(P);
    if (top) { const h = w.knobs.height, onTop = (x, z) => heightAt(x, z) + h * 0.92; for (const c of cutLine(path, 0, 0, path.length, cuts)) api.add(createFence(c.line, { heightAt: onTop, kind: top.kind, tier, lod, knobs: top.knobs }), 'fence', c.s0); }
  } else {
    const spec = P.kind === 'hedge' ? hedgeKnobsOf(P) : fenceKnobsOf(P);
    for (const c of cutLine(path, 0, 0, path.length, cuts)) api.add(createFence(c.line, { heightAt, kind: spec.kind, tier, lod, knobs: { ...spec.knobs, seed: (spec.knobs.seed ?? 1) + Math.round(c.s0) } }), 'fence', c.s0);
    for (const b of stiles) { const a = path.at(sOf(b)); api.add(createStile({ x: b.mid[0], z: b.mid[1], yaw: Math.atan2(a.tz, a.tx) }, { heightAt }), 'stile'); }
  }
  // the gates: a five-bar leaf between stone or timber posts, painted when the style says so; 'none' leaves an open gateway
  if (P.gate !== 'none') for (const c of cuts.filter((q) => q.type === 'gate')) {
    const a = path.at(c.s), g = createGate({ x: c.b.mid[0], z: c.b.mid[1], yaw: Math.atan2(a.tz, a.tx), width: P.gateWidth }, { heightAt, posts: P.post === 'stone' ? 'stone' : 'wood', open: P.open > 0 ? P.open : 0.25, knobs: { paint: P.gate === 'painted' ? 0.9 : 0, weather: 0.35 + 0.6 * P.age } });
    api.add(g, 'gate'); api.gates.push(g);
  }
  // the tall grass, nettles and cow parsley at the foot: the verge engine with a coarse field (tufts only)
  if ((P.foot ?? 0.5) > 0.02) {
    const bb = bboxOf(line, 8), walls = api.parts.filter((p) => p.type === 'wall').map((p) => p.obj), fences = api.parts.filter((p) => p.type === 'fence').map((p) => p.obj);
    api.verge = api.add(createVerge({ lanes: [], walls, fences, bounds: bb, heightAt, groundColour: o.groundColour ?? greenGround, tier, lod, res: 16, grass: env.grass ?? undefined,
      knobs: { tufts: Math.min(1, 0.15 + 0.7 * P.foot * (1.2 - P.care * 0.6)), nettles: 0.1 + 0.5 * P.foot * (1 - P.care * 0.5), umbels: 0.2 * P.foot, tuftHeight: 0.4, clump: 3 } }), 'verge');
  }
  api.stats = () => ({ stones: api.parts.reduce((n, p) => n + (p.obj.stoneCount?.() ?? 0), 0), pieces: api.parts.length, tufts: api.verge?.count?.() ?? 0 });
  return api;
}

// ---------------------------------------------------------------- the lane
export function buildLane(env, P, o = {}) {
  const baseHeight = o.ground ?? flat, tier = tierOf(o), lod = env.lodService ?? null, line = lineOf(P, { line: o.line });
  const group = new THREE.Group(); group.name = 'lane-lines';
  const groundColour = o.groundColour ?? greenGround, probe = new Path(line, { spacing: 0.5, reach: 6 }), L = probe.length, spread = (c) => Array.from({ length: c }, (_, i) => ((i + 1) / (c + 1)) * L);
  const grids = spread(P.grid), fords = spread(P.ford).map((s) => s * 0.9);
  const lane = createLane(line, { heightAt: baseHeight, kind: P.kind, tier, knobs: laneKnobsOf(P), groundColour, grids, fords, laid: !!P.laid });
  const api = assemble(env, group, 'lane', { lane, length: L, heightAt: lane.heightAt, terrainHeightAt: lane.terrainHeightAt });
  api.add(lane, 'lane', 0);
  const ground = lane.heightAt, K = lane.knobs, off = K.width / 2 + K.shoulder + K.verge + 0.6, walls = [], fences = [], style = P.sides !== 'none' ? SIDE_STYLES[P.sides] : null;
  if (style) {
    const gateAt = spread(P.gates).map((s) => ({ s, width: 3.8 })), stileAt = spread(P.stiles).map((s) => ({ s: Math.min(L - 3, s * 0.8 + 1), width: 1.4 }));
    for (const sign of [-1, 1]) {
      const B = boundary.validate({ ...boundaryPreset(P.sides), seed: (P.seed ?? 1) * 3 + (sign + 1) / 2, route: [[-4, 0], [4, 0]] }), here = sign === 1 ? gateAt : [], stilesHere = sign === -1 ? stileAt : [];
      const at = (q) => { const p = probe.at(q.s); return { x: p.x + p.nx * sign * off, z: p.z + p.nz * sign * off, width: q.width }; };
      if (style.type === 'wall') {
        const w = api.add(createWall(probe.offsetLine(sign * off, 2, L - 2, 3), { heightAt: ground, kind: 'drystone', tier, lod, knobs: wallKnobsOf(B), openings: here.map(at), stiles: stilesHere.map((q) => { const r = at(q); return { x: r.x, z: r.z }; }) }), 'wall', 2);
        walls.push(w);
        const top = topOf(B);
        if (top) for (const c of cutLine(probe, sign * off, 2, L - 2, here)) fences.push(api.add(createFence(c.line, { heightAt: (x, z) => ground(x, z) + w.knobs.height * 0.92, kind: top.kind, tier, lod, knobs: top.knobs }), 'fence', c.s0));
      } else {
        const spec = style.type === 'hedge' ? hedgeKnobsOf(B) : fenceKnobsOf(B);
        for (const c of cutLine(probe, sign * off, 2, L - 2, here)) fences.push(api.add(createFence(c.line, { heightAt: ground, kind: spec.kind, tier, lod, knobs: { ...spec.knobs, seed: (spec.knobs.seed ?? 1) + Math.round(c.s0) } }), 'fence', c.s0));
        for (const q of stilesHere) { const r = at(q), p = probe.at(q.s); api.add(createStile({ x: r.x, z: r.z, yaw: Math.atan2(p.tz, p.tx) }, { heightAt: ground }), 'stile'); }
      }
      for (const q of here) { const r = at(q), p = probe.at(q.s); api.add(createGate({ x: r.x, z: r.z, yaw: Math.atan2(p.tz, p.tx), width: 3.6 }, { heightAt: ground, posts: style.type === 'wall' ? 'stone' : 'wood', open: 0.3 }), 'gate'); }
    }
    // a cattle grid's wings: post-and-rail from the lane's edge to the side walls
    for (const gs of grids) for (const sd of [-1, 1]) {
      const p = probe.at(gs), hw = lane.profileAt(gs).hw, a = [p.x + p.nx * sd * (hw + 0.75), p.z + p.nz * sd * (hw + 0.75)], b = [p.x + p.nx * sd * (off - 0.5), p.z + p.nz * sd * (off - 0.5)];
      api.add(createFence([a, b], { heightAt: ground, kind: 'postrail', tier, lod, knobs: { spacing: 1.2, rails: 4, broken: 0, seed: 40 + sd } }), 'fence', gs);
    }
  }
  if (P.verges) {
    const bb = bboxOf(line, 40);
    api.verge = api.add(createVerge({ lanes: [lane], walls, fences, bounds: bb, heightAt: ground, groundColour, tier, lod, res: tier === 'phone' ? 64 : 128, grass: env.grass ?? undefined, knobs: vergeKnobsOf(P) }), 'verge');
    api.groundNode = api.verge.groundNode;
  }
  api.stats = () => ({ stones: walls.reduce((a, w) => a + w.stoneCount(), 0), tufts: api.verge?.count?.() ?? 0, pieces: api.parts.length });
  return api;
}
