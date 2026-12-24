// verge.js: where lane meets grass, wall meets field and fence meets ground (three.js 0.187.0, WebGPU, TSL).
//
//   const verge = createVerge({ lanes, walls, fences, bounds: { x0, z0, size }, heightAt, groundColour, knobs, tier });
//   terrainMaterial colour = verge.groundNode(worldXZ, detail)   (uses groundColour as the field and adds the edges)
//   scene.add(verge.group); each frame verge.update(camera, dt); verge.set(knobs); verge.dispose();
//
// A distance field (RGBA half float over the bounds) tells the terrain shader how far it is from a lane edge, a wall foot
// and a fence line, and (when fields flood) how steep the ground is. The terrain then draws the same trodden soil the lane ribbon draws past its edge (lane.edgeNode), so
// there is no seam, then a lusher verge, a damp bare strip and nettles at wall feet, tussocks under fences.
// Tufts of tall grass, nettles and cow parsley stand along all three, in 48 m tiles drawn near the camera.
import * as THREE from 'three/webgpu';
import { vergeKnobs } from './knobs.js';
export { vergeKnobs };
import { Fn, float, vec2, vec3, vec4, attribute, uniform, texture, positionWorld, positionView, positionGeometry, cameraPosition, mix, smoothstep,
  max, length, sin, cos, select, normalize, cameraViewMatrix } from 'three/tsl';
import { rnd, noise, smooth, tNoise, tFbm, knobValues, knobUniforms, setUniforms, surfaceMaterial,
  addHost, paintHost, hostAt, asValues, eq } from './lane.js';


// one tuft: blades fanning out of a clump, plus two tall stems with a flat head (seed or flower), unit height
function tuftTemplate(blades = 22) {
  const P = [], A = [], idx = [];
  // per template vertex, written here, read by the tuft material and positionNode:
  //   tv.x: t, height up the blade or stem in the unit tuft, 0..1.3 (new: curveu in tuft units; shading darker at the base)
  //   tv.y: part, 0 blade, 1 stem, 2 head (new: part)   tv.z: index of the blade or stem, 0..21 (new: blade)   tv.w: unused, 0
  const v = (x, y, z, t, part, w) => { P.push(x, y, z); A.push(t, part, w, 0); return P.length / 3 - 1; };
  for (let b = 0; b < blades; b++) {
    const a = b / blades * Math.PI * 2 + 0.3 * Math.sin(b * 7.1), lean = 0.25 + 0.35 * ((b * 0.618) % 1), h = 0.55 + 0.45 * ((b * 0.379) % 1), w = 0.011 + 0.01 * ((b * 0.53) % 1);
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, r0 = 0.05 * ((b * 0.71) % 1);
    const ids = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, ww = w * (1 - t * 0.9), x = dx * (r0 + lean * h * t * t), z = dz * (r0 + lean * h * t * t), y = h * (t - 0.15 * lean * t * t);
      ids.push(v(x - px * ww, y, z - pz * ww, t * h, 0, b), v(x + px * ww, y, z + pz * ww, t * h, 0, b));
    }
    for (let k = 0; k < 4; k++) idx.push(ids[k * 2], ids[k * 2 + 1], ids[k * 2 + 2], ids[k * 2 + 1], ids[k * 2 + 3], ids[k * 2 + 2]);
  }
  // stems with compound heads: a ring of small umbellets (seed heads on grass, flowers on umbels)
  for (let s = 0; s < 2; s++) {
    const a = s * 2.4 + 0.7, dx = Math.cos(a) * 0.08, dz = Math.sin(a) * 0.08, h = 1.05 + 0.25 * s, w = 0.004;
    const b0 = v(-w, 0, 0, 0, 1, s), b1 = v(w, 0, 0, 0, 1, s), t0 = v(dx - w, h, dz, h, 1, s), t1 = v(dx + w, h, dz, h, 1, s);
    idx.push(b0, b1, t0, b1, t1, t0);
    for (let u = 0; u < 7; u++) {
      const au = u / 7 * Math.PI * 2 + s, ru = u === 6 ? 0 : 0.055, cx = dx + Math.cos(au) * ru, cz = dz + Math.sin(au) * ru, cy = h + 0.02 - ru * ru * 6, r = 0.022;
      const c = v(cx, cy + 0.006, cz, h, 2, s), q = [];
      for (let k = 0; k < 5; k++) { const aa = k / 5 * Math.PI * 2; q.push(v(cx + Math.cos(aa) * r, cy, cz + Math.sin(aa) * r, h, 2, s)); }
      for (let k = 0; k < 5; k++) idx.push(c, q[k], q[(k + 1) % 5]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('tv', new THREE.Float32BufferAttribute(A, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setIndex(idx);
  return g;
}

export function createVerge(opts) {
  const { lanes = [], walls = [], fences = [], bounds, heightAt, groundColour, tier = 'desktop' } = opts;
  const K = knobValues(vergeKnobs, opts.knobs);
  const U = knobUniforms(vergeKnobs, K);
  U.time = uniform(0);
  const lane0 = lanes[0];
  const res = opts.res ?? (tier === 'phone' ? 512 : 1024);
  const group = new THREE.Group(); group.name = 'verge';

  // ---- the distance field
  const t0 = performance.now();
  // fieldTexture, half-float RGBA over bounds, one texel per `cell` metres, written here, read by groundNode and wetNode
  // (and the host's terrain through them): R distance outside the nearest lane surface edge, m, capped at 40 (new: laneDist);
  // G distance from the nearest wall foot, m, capped 40 (new: wallDist); B distance from the nearest fence line, m, capped 40
  // (new: fenceDist); A ground steepness, rise over run, 0..~2, only filled when flood > 0, else 0 (ours: slope)
  const data = new Uint16Array(res * res * 4), cell = bounds.size / res, H = THREE.DataUtils.toHalfFloat;
  const wallPaths = walls.map(w => ({ path: w.path, hw: w.halfWidthAt() })), fencePaths = fences.map(f => f.path);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const x = bounds.x0 + (i + 0.5) * cell, z = bounds.z0 + (j + 0.5) * cell;
    let le = 40;
    for (const l of lanes) { const q = l.path.nearest(x, z, 30); if (q && !q.end) le = Math.min(le, Math.abs(q.d) - l.profileAt(q.s).hw); }
    let wd = 40;
    for (const w of wallPaths) { const q = w.path.nearest(x, z, 5.5); if (q) wd = Math.min(wd, Math.abs(q.d) - w.hw); }
    let fd = 40;
    for (const p of fencePaths) { const q = p.nearest(x, z, 5.5); if (q) fd = Math.min(fd, Math.abs(q.d)); }
    const k = (j * res + i) * 4;
    // A: steepness of the ground (rise over run), only needed when fields may flood: paddies lie on flat land
    const slope = K.flood > 0 ? Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2 : 0;
    data[k] = H(le); data[k + 1] = H(wd); data[k + 2] = H(fd); data[k + 3] = H(slope);
  }
  const fieldTex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.HalfFloatType);
  fieldTex.magFilter = THREE.LinearFilter; fieldTex.minFilter = THREE.LinearFilter; fieldTex.wrapS = fieldTex.wrapT = THREE.ClampToEdgeWrapping;
  fieldTex.needsUpdate = true;
  const fieldMs = performance.now() - t0;
  const B = { x0: uniform(bounds.x0), z0: uniform(bounds.z0), size: uniform(bounds.size) };
  const fieldAt = wp => texture(fieldTex, wp.sub(vec2(B.x0, B.z0)).div(B.size));

  // water standing in the fields: beyond the lane's banks, away from walls
  const wetAt = (wp, f) => U.flood.mul(smoothstep(0.075, 0.035, f.w)).mul(lane0 ? smoothstep(lane0.outerEdge() + 2.5, lane0.outerEdge() + 4, f.x) : float(1)).mul(smoothstep(0.4, 1.2, f.y)).mul(smoothstep(0.3, 0.9, f.z));
  // 0..1 wet for the terrain material: it should drop roughness and add the sky by Fresnel there
  const wetNode = Fn(([wp]) => wetAt(wp, fieldAt(wp)));
  // ---- the ground near edges, for the host terrain shader
  const groundNode = Fn(([wp, detail]) => {
    const f = fieldAt(wp).toVar();
    const base = vec3(groundColour(wp)).toVar();
    const n = tFbm({ p: wp.mul(0.9), salt: 701 }), n2 = tNoise({ p: wp.mul(3.7), salt: 702 });
    // the lane edge: exactly what the ribbon draws past its own edge
    const edge = lane0 ? vec3(lane0.edgeNode(wp, f.x, detail)) : base;
    let c = mix(edge, base, smoothstep(2.5, 3.5, f.x));
    // long verge grass beside lanes, and the strips at wall feet and under fences
    const laneVerge = lane0 ? smoothstep(0.1, 0.6, f.x.sub(lane0.knobs.shoulder)).mul(smoothstep(lane0.outerEdge() + 3.5, lane0.outerEdge() + 0.5, f.x)) : float(0);
    const wallFoot = smoothstep(1.4, 0.2, f.y.add(n.sub(0.5).mul(0.6)));
    const fenceFoot = smoothstep(0.9, 0.15, f.z.add(n.sub(0.5).mul(0.4)));
    const long = max(max(laneVerge, wallFoot.mul(0.9)), fenceFoot).mul(U.lush).toVar();
    const tall = mix(U.vergeColour, U.strawColour, smoothstep(0.45, 0.8, n2.mul(0.6).add(n.mul(0.6)).mul(U.dry.mul(1.3).add(0.3)))).mul(n2.sub(0.5).mul(0.3).add(1));
    c = mix(c, tall, long.mul(0.75));
    // bare, damp soil and moss right at the wall foot; dark nettle patches near it
    const bare = smoothstep(0.32, 0.05, f.y.add(n2.sub(0.5).mul(0.15))).mul(U.wallStrip);
    const soil = lane0 ? vec3(lane0.soilNode(wp, detail)).mul(0.6) : vec3(0.18, 0.15, 0.11);
    c = mix(c, mix(soil, U.nettleColour.mul(0.7), n.mul(0.6)), bare);
    const nettle = smoothstep(0.62, 0.72, tFbm({ p: wp.mul(0.35), salt: 703 }).add(U.nettles.mul(0.35))).mul(wallFoot);
    c = mix(c, U.nettleColour.mul(n2.mul(0.4).add(0.8)), nettle.mul(0.7));
    // paddies: rows of young rice standing in the water
    const rice = smoothstep(0.35, 0.5, sin(wp.x.mul(0.87).add(wp.y.mul(0.5)).mul(20.9)).mul(0.5).add(0.5)).mul(tNoise({ p: wp.mul(6), salt: 704 }).mul(0.5).add(0.5)).mul(detail).add(float(1).sub(detail).mul(0.35));
    c = mix(c, mix(vec3(0.03, 0.05, 0.05), U.vergeColour.mul(1.1), rice.mul(0.55)), wetAt(wp, f));
    // snow from the lane's own snow knob, patchy, thinner on the verges
    if (lane0 && lane0.knobs.snow > 0) c = mix(c, vec3(0.9, 0.92, 0.96), smoothstep(0.3, 0.6, lane0.uniforms.snow.add(n.sub(0.5).mul(0.6)).sub(long.mul(0.15))));
    return c;
  });

  // ---- the edges, for a host's own grass: the lines the tufts follow and a mask that keeps the road bare (the tuft pool's `lines` and `mask`, sdk/src/recipes/tuft-pool.js)
  // lines: [{ pts: [[x, y, z], ...], h }]  one for each side of a lane, each side of a wall, each fence  mask(x, z): 0 on the lane's surface, 1 clear
  function edgeLines() {
    const out = [];
    for (const l of lanes) for (const side of [-1, 1]) {
      const pts = []; for (let s = 0; s <= l.path.length; s += 3) { const p = l.path.at(s), off = (l.profileAt(s).hw + l.knobs.shoulder + 0.15) * side, x = p.x + p.nx * off, z = p.z + p.nz * off; pts.push([x, heightAt(x, z), z]); }
      out.push({ pts, h: K.tuftHeight, kind: 'lane' });
    }
    for (const w of walls) for (const side of [-1, 1]) {
      const pts = [], hw = w.halfWidthAt() + 0.12; for (let s = 0; s <= w.path.length; s += 3) { const p = w.path.at(s), x = p.x + p.nx * hw * side, z = p.z + p.nz * hw * side; pts.push([x, heightAt(x, z), z]); }
      out.push({ pts, h: K.tuftHeight * 0.8, kind: 'wall' });
    }
    for (const f of fences) { const pts = []; for (let s = 0; s <= f.path.length; s += 3) { const p = f.path.at(s); pts.push([p.x, heightAt(p.x, p.z), p.z]); } out.push({ pts, h: K.tuftHeight, kind: 'fence' }); }
    return out;
  }
  const laneMask = (x, z) => { let e = Infinity; for (const l of lanes) e = Math.min(e, l.edgeDistance(x, z)); return e === Infinity ? 1 : smooth(-0.15, 0.3, e); };
  // a host that grows grass of its own (the carpet's tuft pool) takes the verge's grass lines and mask; the verge then plants only what a pool does not: nettles and cow parsley, and the ground's own colour
  const hostGrass = typeof opts.grass === 'function' ? opts.grass({ lines: edgeLines(), mask: laneMask }) : null;

  // ---- tufts: scattered along lane verges, wall feet and fences, in clumps
  // one entry for each tuft: [x, y, z, yaw, height m, type (0 grass, 1 nettle, 2 umbel), seed 0..1, 0]
  const TILE = 48, tiles = new Map(), all = [];
  const place = (x, z, type, hScale) => {
    if (hostGrass && type === 0) return;
    const r = rnd(Math.floor(x * 37), Math.floor(z * 41), 711), n = Math.max(1, Math.round(K.clump * (type === 1 ? 1.4 : type === 2 ? 0.5 : 1)));
    for (let c = 0; c < n; c++) {
      const jx = c ? (rnd(c, Math.floor(x * 11), 715) - 0.5) * 0.45 : 0, jz = c ? (rnd(c, Math.floor(z * 13), 717) - 0.5) * 0.45 : 0, X = x + jx, Z = z + jz, rc = rnd(Math.floor(X * 53), Math.floor(Z * 59), 719 + c);
      const key = Math.floor(X / TILE) + ',' + Math.floor(Z / TILE);
      if (!tiles.has(key)) tiles.set(key, { list: [], cx: (Math.floor(X / TILE) + 0.5) * TILE, cz: (Math.floor(Z / TILE) + 0.5) * TILE });
      const rec = [X, heightAt(X, Z) - 0.02, Z, rc * 6.283, K.tuftHeight * hScale * (0.55 + 0.75 * rnd(Math.floor(X * 13), Math.floor(Z * 17), 713 + c)) * (c ? 0.8 : 1), type, c ? rc : r, 0];
      tiles.get(key).list.push(rec); all.push(rec);
    }
  };
  function scatter() {
    const dens = tier === 'phone' ? 0.5 : 1, per = K.tufts * dens + 0.05;
    for (const l of lanes) {
      const Kl = l.knobs, step = 0.2 / per;
      for (let s = 0, i = 0; s < l.path.length; s += step, i++) for (const side of [-1, 1]) {
        const P = l.profileAt(s), p = l.path.at(s), r1 = rnd(i, side, 721), r2 = rnd(i, side, 723), r3 = rnd(i, side, 725);
        const off = P.hw + Kl.shoulder * 0.7 + Math.pow(r1, 1.6) * (Kl.verge + Kl.bank * 0.8 + 0.4);
        const x = p.x + p.nx * side * off + (r2 - 0.5) * step, z = p.z + p.nz * side * off + (r3 - 0.5) * step;
        const t = r2 < K.umbels * 0.18 ? 2 : r3 < K.nettles * 0.06 ? 1 : 0;
        place(x, z, t, t === 2 ? 1.25 : 1);
      }
    }
    for (const w of walls) {
      const hw = w.halfWidthAt(), step = 0.26 / per;
      for (let s = 0, i = 0; s < w.path.length; s += step, i++) for (const side of [-1, 1]) {
        const p = w.path.at(s), r1 = rnd(i, side, 731), r2 = rnd(i, side, 733), off = hw + 0.06 + r1 * r1 * 0.6;
        const x = p.x + p.nx * side * off, z = p.z + p.nz * side * off;
        const nettle = noise(x * 0.3, z * 0.3, 735) < K.nettles * 0.75;
        place(x, z, nettle && r2 < 0.8 ? 1 : (r2 < K.umbels * 0.1 ? 2 : 0), nettle ? 0.9 : 1);
      }
    }
    for (const f of fences) {
      const step = 0.36 / per;
      for (let s = 0, i = 0; s < f.path.length; s += step, i++) {
        const p = f.path.at(s), r1 = rnd(i, 0, 741), off = (r1 - 0.5) * 0.7, x = p.x + p.nx * off, z = p.z + p.nz * off;
        place(x, z, rnd(i, 1, 743) < K.nettles * 0.08 ? 1 : 0, 1.15);
      }
    }
  }

  // the tuft's material: colour from the ground under it, darker at the base, lighter at the tips. On its own it reads each tuft from instance attributes; in the LOD service (opts.lod) the kind gives
  // the position, the height (the instance scale) and the seed, so one material serves every tuft of its type
  const near = p => smoothstep(U.range, U.range.mul(0.75), length(p.sub(cameraPosition)));
  function tuftMaterial(typeConst) {
    const L = opts.lod?.nodes ?? null;
    const mat = surfaceMaterial(() => {
      const tv = attribute('tv', 'vec4'), iA = L ? null : attribute('iA', 'vec4'), iB = L ? null : attribute('iB', 'vec4');
      const part = tv.y, type = L ? float(typeConst) : iB.y, seed = L ? L.seed : iB.z;
      const wp = L ? L.position.xz : iA.xz;
      const base = vec3(groundColour(wp));
      const g = mix(U.vergeColour, U.strawColour, smoothstep(0.5, 0.95, seed.mul(U.dry.add(0.4)))).mul(0.75).add(base.mul(0.25));
      let c = mix(g.mul(0.9), g.mul(1.45), tv.x.clamp(0, 1).pow(0.7));
      c = select(eq(type, 1), mix(U.nettleColour.mul(1.1), U.nettleColour.mul(2.1), tv.x.clamp(0, 1)), c);
      c = select(eq(part, 1), mix(U.strawColour.mul(0.6), U.strawColour, seed), c);
      c = select(eq(part, 2), select(eq(type, 2), U.flowerColour, U.strawColour.mul(0.8)), c);
      // light comes through blades from behind: a soft, upward-facing normal
      const up = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
      return { albedo: c, rough: float(0.8), normal: up, ao: tv.x.clamp(0, 1).mul(0.3).add(0.7) };
    }, { name: 'tuft', side: THREE.DoubleSide, host: !L });
    mat.positionNode = Fn(() => {
      const tv = attribute('tv', 'vec4'), p0 = positionGeometry;
      const iA = L ? null : attribute('iA', 'vec4'), iB = L ? null : attribute('iB', 'vec4');
      const type = L ? float(typeConst) : iB.y, h = L ? float(1) : iB.x, seed = L ? L.seed : iB.z, at = L ? L.position : iA.xyz;
      // nettles: broad, upright; umbels: tall stems; grass: hide the heads on some
      const wide = select(eq(type, 1), float(2.3), float(1));
      const keepHead = select(eq(type, 2), float(1), select(seed.greaterThan(0.45), float(1), float(0)));
      const partScale = select(tv.y.greaterThan(0.5), select(eq(type, 1), float(0), keepHead), float(1));
      let p = vec3(p0.x.mul(wide), p0.y, p0.z.mul(wide)).mul(h).mul(partScale);
      if (!L) p = p.mul(near(iA.xyz));
      // sway: grows with height squared, gusts move along the wind
      const ph = at.x.mul(0.21).add(at.z.mul(0.17));
      const sw = sin(U.time.mul(1.9).add(ph)).mul(0.6).add(sin(U.time.mul(0.7).add(ph.mul(0.5))).mul(0.4)).mul(U.wind).mul(0.12);
      const k = p0.y.mul(p0.y);
      if (L) return p.add(vec3(sw.mul(k), 0, sw.mul(k).mul(0.4)));
      const c = cos(iA.w), s = sin(iA.w);
      p = vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s)));
      return p.add(vec3(sw.mul(k).mul(h), 0, sw.mul(k).mul(h).mul(0.4))).add(iA.xyz);
    })();
    return mat;
  }
  const mat = opts.lod ? null : tuftMaterial(0);

  let meshes = [];
  // setHost() calls, re-applied whenever the tufts are rebuilt; a tuft's key is its [x, z]
  const hostRanges = [];
  const circle = w => w ? ([x, z]) => Math.hypot(x - w.x, z - w.z) < w.r : () => true;
  // the service's kinds: grass without and with seed heads, nettles, umbels; each with a full tuft and a lighter one for when it is small on screen
  let kinds = null;
  function buildKinds() {
    // one set of kinds for the whole service (it holds 32 and a field of walls has hundreds of verges): the first verge's colours make the materials, every verge after it adds its tufts as instances
    const lod = opts.lod, shared = (lod.lanesKinds ??= {}), full = tuftTemplate(tier === 'phone' ? 12 : 22), light = tuftTemplate(6), wideOf = g => { const q = g.clone(), p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 2.3, p.getY(i), p.getZ(i) * 2.3); return q; };
    const make = (name, typeConst, g0, g1) => ({ type: typeConst, name, h: shared[name] ??= lod.register('verge-' + name, { levels: [{ geometry: g0, material: tuftMaterial(typeConst), maxPixels: Infinity }, { geometry: g1, material: tuftMaterial(typeConst), maxPixels: 70 }], impostor: null, far: null, castShadow: false, receiveShadow: true }), ids: [] });
    kinds = { grass: make('grass', 0, full, light), nettle: make('nettle', 1, wideOf(full), wideOf(light)), umbel: make('umbel', 2, full, light) };
    for (const t of all) {
      const k = t[5] === 1 ? kinds.nettle : t[5] === 2 ? kinds.umbel : kinds.grass;
      (k.pending ??= []).push({ x: t[0], y: t[1], z: t[2], yaw: t[3], scale: t[4], seed: t[6] });
    }
    for (const k of Object.values(kinds)) if (k.pending) { k.at = k.pending.map(p => [p.x, p.z]); k.ids = Array.from(k.h.add(k.pending)); delete k.pending; }
  }
  function buildTufts() {
    for (const m of meshes) { group.remove(m.mesh); m.mesh.geometry.dispose(); }
    meshes = []; tiles.clear(); all.length = 0;
    if (kinds) { for (const k of Object.values(kinds)) if (k?.ids.length) k.h.remove(k.ids); kinds = null; }
    scatter();
    if (opts.lod) { buildKinds(); return; }
    const template = tuftTemplate(tier === 'phone' ? 12 : 22);
    for (const [, t] of tiles) {
      const n = t.list.length, iA = new Float32Array(n * 4), iB = new Float32Array(n * 4);
      t.list.forEach((v, i) => { iA.set(v.slice(0, 4), i * 4); iB.set(v.slice(4, 8), i * 4); });
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(new THREE.BufferAttribute(template.index.array, 1));
      for (const a of ['position', 'normal', 'tv']) g.setAttribute(a, new THREE.BufferAttribute(template.attributes[a].array, template.attributes[a].itemSize));
      g.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 4));
      g.instanceCount = n;
      paintHost(addHost(g), i => [iA[i * 4], iA[i * 4 + 2]], hostRanges);
      const y = heightAt(t.cx, t.cz);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.cx, y, t.cz), TILE * 0.75 + 20);
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.name = 'verge-tufts'; mesh.visible = false;
      group.add(mesh); meshes.push({ mesh, centre: g.boundingSphere.center, n });
    }
    template.dispose();
  }
  buildTufts();
  const cam = new THREE.Vector3();
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    group, knobs: K, uniforms: U, fieldTexture: fieldTex, fieldMs, groundNode, wetNode, edgeLines, mask: laneMask, grassFromHost: !!hostGrass,
    update(camera, dt = 1 / 60) {
      U.time.value += dt * (reduced ? 0.05 : 1);
      if (opts.lod) return kinds ? Object.values(kinds).reduce((a, k) => a + (k ? k.ids.length : 0), 0) : 0;
      camera.getWorldPosition(cam);
      let drawn = 0;
      for (const m of meshes) { const v = Math.hypot(cam.x - m.centre.x, cam.z - m.centre.z) < K.range + TILE * 0.75; m.mesh.visible = v; if (v) drawn += m.n; }
      return drawn;
    },
    count: () => (opts.lod ? all.length : meshes.reduce((a, m) => a + m.n, 0)),
    // the host slot (HOST in lane.js) per tuft: { tint, wetness, snow, moss, lichen, wear, damage, age } inside { x, z, r } (metres), or everywhere. In the LOD service the whole kind takes
    // the tint, wetness, snow and moss (the service's own per-instance attributes), by instance
    setHost(v, where) {
      const r = { test: circle(where), v }; hostRanges.push(r);
      if (opts.lod && kinds) { for (const k of Object.values(kinds)) if (k?.ids.length) k.h.setAttributes(k.ids.filter((id, j) => r.test(k.at?.[j] ?? [0, 0])), { wetness: v.wetness, snow: v.snow, moss: v.moss, age: v.age }); return; }
      for (const m of meshes) { const a = m.mesh.geometry.attributes.iA.array; paintHost(m.mesh.geometry.attributes.host, i => [a[i * 4], a[i * 4 + 2]], [r]); }
    },
    setAttributes(name, value, where) { this.setHost(asValues(name, value), where); },
    getHost: (x, z) => hostAt(hostRanges, [x, z]),
    hostAttributes: () => meshes.map(m => m.mesh.geometry.attributes.host),
    set(knobs = {}) {
      Object.assign(K, knobs); setUniforms(U, vergeKnobs, knobs);
      if (['tufts', 'tuftHeight', 'nettles', 'umbels', 'clump'].some(k => k in knobs)) buildTufts();
    },
    dispose() {
      for (const m of meshes) m.mesh.geometry.dispose();
      if (kinds) for (const k of Object.values(kinds)) if (k?.ids.length) k.h.remove(k.ids);
      mat?.dispose(); fieldTex.dispose();
    },
  };
}
