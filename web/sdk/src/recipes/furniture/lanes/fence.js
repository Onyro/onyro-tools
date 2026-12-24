// fence.js: const f = createFence(line, { heightAt, kind, knobs, tier }); kind: postrail | barbed | picket | wattle | hedge const g = createGate({ x, z, yaw, width }, { heightAt, kind: 'fivebar', posts: 'stone' | 'wood', open, knobs }); const st = createStile({ x, z, yaw }, { heightAt }); each: { group, path?, update(camera), set(knobs), dispose() } All the wood is one instanced box per piece (post, rail, picket, rod, bar), posed and weathered in TSL: grain along the piece, cracks, knots, lichen, peeling paint. Wire widens to stay about a pixel thick far away. The hedge is a leafy swept mass with leaf cards on its skin near the camera, laid stems showing at the foot, and hedgerow trees.
import * as THREE from 'three/webgpu';
import { viewHeightPx } from '../../../speed/view-size.js';
import { fenceKnobs, FENCE_KINDS, fenceKindDefaults } from './knobs.js';
export { fenceKnobs, FENCE_KINDS, fenceKindDefaults };
import { Fn, float, vec2, vec3, vec4, attribute, uniform, positionWorld, positionView, positionGeometry, normalGeometry, normalLocal,
  normalWorldGeometry, cameraPosition, cameraViewMatrix, mix, smoothstep, abs, max, min, length, normalize, select, sin, cos, fract, floor, sign } from 'three/tsl';
import { Path, rnd, noise, fbm, smooth, tNoise, tFbm, tRnd, tCell, knobValues, knobUniforms, setUniforms, surfaceMaterial, bumpView,
  addHost, paintHost, hostAt, hostMax, asValues, hostName, sRange } from './lane.js';

const KINDCODE = { wood: 0, wire: 2, barb: 3 };

// ---------------------------------------------------------------- shared wood: instanced boxes posed in the vertex shader
// per piece instance, a row of 12 floats written by the builders below (span() and the pieces.push calls), split by
// instancedPieces(), read by woodMaterial and its positionNode:
//   iA.xyz: P, centre of the piece in world space, m (Houdini P), iA.w: yaw about world up, radians (part of Houdini orient)
//   iB.xyz: scale, size along local x, y, z, m: x along a rail, y up a post (Houdini scale)
//   iB.w: type, 0 wood, 2 wire, 3 barb, 4 dressed or split stone, 5 bark (new: type)
//   iC.x: pitch about local x, iC.y: roll about local z, radians (both part of Houdini orient)
//   iC.z: seed, 0..1 per piece: grain, knots, chips (ours: seed)
//   iC.w: unused, always 0 (reserved; was going to be 'broken')
function woodMaterial(U, pixel) {
  const mat = surfaceMaterial(() => {
    const iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');
    const wp = positionWorld.toVar(), dist = length(positionView).toVar();
    const detail = smoothstep(70, 10, dist).toVar();
    const lp = positionGeometry.mul(iB.xyz).toVar();
    const lp0 = positionGeometry.y.add(0.5).mul(iB.y).sub(0.3);
    const vertical = iB.y.greaterThan(iB.x);
    const along = select(vertical, lp.y, lp.x), across = select(vertical, lp.x.add(lp.z), lp.y.add(lp.z));
    const seed = iC.z.mul(91);
    // grain, cracks and knots along the piece; silvered as it weathers
    const grain = tNoise({ p: vec2(along.mul(1.2).add(seed), across.mul(55)), salt: 801 });
    const crack = smoothstep(0.03, 0.0, abs(tNoise({ p: vec2(along.mul(0.6).add(seed), across.mul(18)), salt: 802 }).sub(0.5))).mul(detail);
    const knot = tCell({ p: vec2(along.mul(4).add(seed), across.mul(9)), salt: 803, jit: 0.8 });
    const knotM = smoothstep(0.18, 0.06, knot.x).mul(select(knot.z.lessThan(0.08), float(1), float(0))).mul(detail);
    const fresh = vec3(0.55, 0.38, 0.22);
    let c = mix(fresh, U.wood, U.weather).mul(grain.mul(0.35).add(0.8)).mul(tRnd({ c: vec2(seed, 1), salt: 804 }).mul(0.25).add(0.85));
    c = mix(c, c.mul(0.35), max(crack.mul(U.weather), knotM));
    // paint, peeling where the wood is weathered
    const peel = smoothstep(0.42, 0.5, tFbm({ p: vec2(along.mul(3).add(seed), across.mul(9)), salt: 805 }).add(U.weather.mul(0.25)).sub(0.12));
    const painted = U.paint.mul(float(1).sub(peel)).toVar();
    c = mix(c, vec3(0.86, 0.85, 0.8).mul(grain.mul(0.08).add(0.95)), painted);
    // lichen on old wood
    const lc = tCell({ p: wp.xz.add(wp.y).mul(9), salt: 806, jit: 1 });
    const lich = smoothstep(0.22, 0.12, lc.x).mul(select(lc.z.lessThan(U.lichen.mul(0.5)), float(1), float(0))).mul(float(1).sub(painted)).mul(U.weather);
    c = mix(c, vec3(0.62, 0.66, 0.5), lich.mul(0.7));
    const type = iB.w;
    c = select(type.greaterThan(1.5), vec3(0.12, 0.115, 0.11), c);
    // 4: dressed stone (gateposts), 5: bark
    const sn = tFbm({ p: vec2(along.mul(3).add(seed), across.mul(3)), salt: 807 });
    const stoneC = U.stone.mul(sn.mul(0.7).add(0.65)).mul(tNoise({ p: vec2(along, across).mul(30), salt: 808 }).mul(0.2).add(0.85));
    // granite speckle, broad lichen patches (grey-green and yellow), moss at the foot
    const speck = tNoise({ p: vec2(along, across).mul(90), salt: 834 });
    const lfb = tFbm({ p: vec2(along.mul(1.4).add(seed), across.mul(1.4)), salt: 835 });
    const lichS = smoothstep(0.55, 0.62, lfb.add(U.lichen.mul(0.25))).mul(U.lichen.add(0.2).min(1));
    let sc = stoneC.mul(smoothstep(0.45, 0.75, speck).mul(0.35).add(0.82));
    sc = mix(sc, mix(vec3(0.66, 0.68, 0.56), vec3(0.78, 0.68, 0.32), smoothstep(0.6, 0.7, tNoise({ p: vec2(along, across).mul(3).add(seed), salt: 836 }))), lichS.mul(0.75));
    sc = mix(sc, vec3(0.2, 0.26, 0.1), smoothstep(0.35, 0.0, lp0).mul(0.6));
    c = select(type.greaterThan(3.5), sc, c);
    const furrow = smoothstep(0.35, 0.65, tNoise({ p: vec2(along.mul(2), across.mul(14)), salt: 809 }));
    c = select(type.greaterThan(4.5), mix(vec3(0.09, 0.08, 0.07), vec3(0.3, 0.28, 0.25), furrow).mul(grain.mul(0.3).add(0.8)), c);
    const rough = select(type.greaterThan(1.5), float(0.55), mix(float(0.85), float(0.55), painted));
    const h = select(type.greaterThan(3.5), sn.mul(0.05).add(speck.mul(0.004)).add(tNoise({ p: vec2(along, across).mul(9).add(seed), salt: 837 }).mul(0.012)), grain.mul(0.0015).sub(crack.mul(0.004))).mul(detail);
    return { albedo: c, rough, h };
  }, { name: 'wood', host: true });
  mat.positionNode = Fn(() => {
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');
    const p0 = positionGeometry;
    // picket tops come to a point; wire keeps about a pixel wide with distance
    const type = iB.w;
    const point = select(U.pointed.greaterThan(0.5).and(iB.y.greaterThan(iB.x.mul(4))).and(type.lessThan(0.5)), smoothstep(0.25, 0.5, p0.y), float(0));
    const dist = length(iA.xyz.sub(cameraPosition));
    const minW = dist.mul(pixel).mul(0.9);
    const wide = select(type.greaterThan(1.5).and(type.lessThan(2.5)), max(minW.div(iB.y), float(1)), float(1));
    const barbFade = select(type.greaterThan(2.5).and(type.lessThan(3.5)), smoothstep(25, 12, dist), float(1));
    let q = vec3(p0.x.mul(float(1).sub(point)), p0.y, p0.z).mul(iB.xyz).mul(vec3(1, wide, wide)).mul(barbFade).toVar();
    // dressed or split stone (type 4): a ragged top and chipped edges, in metres
    const isStone = select(type.greaterThan(3.5).and(type.lessThan(4.5)), float(1), float(0)).mul(U.slabShape);
    const sseed = iC.z.mul(53);
    const top = smoothstep(0.2, 0.5, p0.y), side = smoothstep(0.3, 0.5, abs(p0.x));
    const rag = tNoise({ p: vec2(p0.x.mul(3).add(sseed), sseed), salt: 831 }).sub(0.5).mul(iB.y.mul(0.16)).mul(top);
    const chip = tNoise({ p: vec2(p0.y.mul(6).add(sseed), p0.x.mul(2)), salt: 832 }).mul(0.05).mul(side);
    q = q.add(vec3(sign(p0.x).negate().mul(chip), rag, tNoise({ p: p0.xy.mul(5).add(sseed), salt: 833 }).sub(0.5).mul(0.02)).mul(isStone));
    const cp = cos(iC.x), sp = sin(iC.x), cr = cos(iC.y), sr = sin(iC.y), cy = cos(iA.w), sy = sin(iA.w);
    const rot = v => {
      const rz = vec3(v.x.mul(cr).sub(v.y.mul(sr)), v.x.mul(sr).add(v.y.mul(cr)), v.z);
      const rx = vec3(rz.x, rz.y.mul(cp).sub(rz.z.mul(sp)), rz.y.mul(sp).add(rz.z.mul(cp)));
      return vec3(rx.x.mul(cy).add(rx.z.mul(sy)), rx.y, rx.z.mul(cy).sub(rx.x.mul(sy)));
    };
    normalLocal.assign(rot(normalGeometry));
    return rot(q).add(iA.xyz);
  })();
  return mat;
}
const boxTemplate = () => new THREE.BoxGeometry(1, 1, 1, 3, 3, 1);
function instancedPieces(list, template, material, shadow = true) {
  const n = list.length, iA = new Float32Array(n * 4), iB = new Float32Array(n * 4), iC = new Float32Array(n * 4);
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity), v = new THREE.Vector3();
  list.forEach((p, i) => { iA.set(p.slice(0, 4), i * 4); iB.set(p.slice(4, 8), i * 4); iC.set(p.slice(8, 12), i * 4); v.set(p[0], p[1], p[2]); lo.min(v); hi.max(v); });
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(new THREE.BufferAttribute(template.index.array, 1));
  for (const a of ['position', 'normal', 'uv']) if (template.attributes[a]) g.setAttribute(a, new THREE.BufferAttribute(template.attributes[a].array, template.attributes[a].itemSize));
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(iC, 4));
  g.instanceCount = n;
  addHost(g);
  g.boundingSphere = new THREE.Sphere(lo.clone().add(hi).multiplyScalar(0.5), Math.max(1, lo.distanceTo(hi) / 2 + 3));
  const m = new THREE.Mesh(g, material); m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
// a piece between two points a and b (each [x, y, z]): local x along it
function span(a, b, thick, tall, type, seed, roll = 0, extra = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dz), L = Math.hypot(len, dy);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(-dz, dx), L + extra, tall, thick, type, 0, Math.atan2(dy, len) + roll, seed, 0];
}

// ---------------------------------------------------------------- foliage (hedges and hedgerow trees)
function foliageMaterial(U) {
  return surfaceMaterial(() => {
    const wp = positionWorld.toVar(), dist = length(positionView).toVar();
    const detail = smoothstep(90, 12, dist).toVar();
    // leaf clusters seen from all sides: two projections of a cellular pattern
    const c1 = tCell({ p: wp.xz.add(wp.y.mul(0.7)).mul(7), salt: 811, jit: 1 }), c2 = tCell({ p: vec2(wp.x.add(wp.z), wp.y).mul(7), salt: 812, jit: 1 });
    const cl = min(c1.x, c2.x), id = select(c1.x.lessThan(c2.x), c1.z, c2.z);
    const big = tFbm({ p: wp.xz.mul(0.25).add(wp.y.mul(0.3)), salt: 813 }), mid = tFbm({ p: wp.xz.mul(1.3).add(wp.y), salt: 814 });
    // holes into the dark inside of the hedge
    const hole = smoothstep(0.62, 0.78, mid.add(big.sub(0.5).mul(0.4))).mul(U.ragged.mul(0.6).add(0.3)).toVar();
    let c = mix(U.leaf, U.leaf2, smoothstep(0.35, 0.75, big.add(id.sub(0.5).mul(0.3)))).mul(id.mul(0.35).add(0.75));
    c = c.mul(smoothstep(0.55, 0.0, cl).mul(0.45).mul(detail).add(0.75));
    c = mix(c, c.mul(0.18), hole);
    const fl = smoothstep(0.75, 0.85, tNoise({ p: wp.xz.add(wp.y).mul(2.3), salt: 815 }).add(U.flowers.mul(0.35)).sub(0.15)).mul(smoothstep(0.12, 0.05, cl)).mul(float(1).sub(hole));
    c = mix(c, U.flower, fl.mul(0.9));
    const h = smoothstep(0.5, 0.0, cl).mul(0.05).sub(hole.mul(0.12)).mul(detail);
    const emissive = U.glowColour.mul(U.glow).mul(hole.mul(0.8).add(0.1));
    return { albedo: c, rough: float(0.75), h, ao: float(1).sub(hole.mul(0.6)), emissive };
  }, { name: 'leaf', host: true });
}
// leaf cards: small quads with a procedural leaf-cluster cut-out, on the hedge skin near the camera
// per card instance, written by hedgeCardChunk(), read here: iA.xyz: P, card centre, m (Houdini P), iA.w: yaw, radians;
// iB.x: pscale, card size, m, 0.16..0.28 (Houdini pscale); iB.y: pitch, radians, -1.2..1.2; iB.z: seed, 0..1, picks the
// leaf shade and salts the cut-out (ours: seed); iB.w and iC: unused, 0. uv: the quad's 0..1 (Houdini uv)
// L: the LOD service's nodes (opts.lod): the kind gives the card its place, turn, size and seed, and the material needs only the quad
function cardMaterial(U, L = null) {
  const seedOf = () => (L ? L.seed : attribute('iB', 'vec4').z);
  const m = surfaceMaterial(() => {
    const sd = seedOf();
    const u = attribute('uv', 'vec2');
    const c = mix(U.leaf, U.leaf2, sd.mul(sd)).mul(sd.mul(0.35).add(0.6)).mul(u.y.mul(0.3).add(0.75));
    const up = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
    return { albedo: c, rough: float(0.7), normal: up };
  }, { name: 'card', side: THREE.DoubleSide, host: !L, alpha: Fn(() => {
    const u = attribute('uv', 'vec2');
    const cell = tCell({ p: u.mul(4.5).add(seedOf().mul(17)), salt: 821, jit: 0.9 });
    const leaf = smoothstep(0.4, 0.3, cell.x);
    const r = length(u.sub(0.5));
    return leaf.mul(smoothstep(0.5, 0.3, r));
  })(), alphaTest: 0.5 });
  if (!L) m.positionNode = Fn(() => {
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4');
    const p0 = positionGeometry, s = iB.x;
    const f = smoothstep(45, 32, length(iA.xyz.sub(cameraPosition)));
    const cy = cos(iA.w), sy = sin(iA.w), cp = cos(iB.y), sp = sin(iB.y);
    const q = vec3(p0.x, p0.y.mul(cp), p0.y.mul(sp)).mul(s).mul(f);
    return vec3(q.x.mul(cy).add(q.z.mul(sy)), q.y, q.z.mul(cy).sub(q.x.mul(sy))).add(iA.xyz);
  })();
  return m;
}

// ---------------------------------------------------------------- createFence
// Fences and hedges with the same kind, tier and knobs (apart from the seed) share materials and uniforms: the shaders
// take their randomness from per-piece data, so one set of shaders serves every fence of a look.
const looks = new Map();
export function createFence(line, opts = {}) {
  const { heightAt, tier = 'desktop' } = opts;
  let kind = opts.kind || 'postrail';
  let K = knobValues(fenceKnobs, fenceKindDefaults[kind], opts.knobs);
  const { seed: _seed, ...lookKnobs } = K;
  const lookKey = kind + '|' + tier + '|' + JSON.stringify(lookKnobs);
  let look = looks.get(lookKey);
  if (!look) {
    look = { U: knobUniforms(fenceKnobs, K), pixel: uniform(0.001), users: 0, wood: null, leaf: null, cards: null };
    look.U.pointed = uniform(kind === 'picket' ? 1 : 0); look.U.slabShape = uniform(kind === 'slab' ? 1 : 0); looks.set(lookKey, look);
  }
  look.users++;
  const U = look.U, pixel = look.pixel;
  const path = new Path(line, { spacing: 0.25, reach: 6 });
  const group = new THREE.Group(); group.name = 'fence-' + kind;
  const template = boxTemplate();
  let wood = null, leaf = null, cards = null, cardChunks = [];
  // setHost() calls, re-applied after every build and to leaf-card chunks as they are made. A piece's key is the arc length
  // of the nearest point on the fence line (pieces more than 8 m off it, rare, only take whole-fence values)
  const hostRanges = [];
  const brokenAt = s => Math.min(1, K.broken + hostMax(hostRanges, "damage", s));
  const keyOf = g => {
    if (g.userData.hostS) return g.userData.hostS;
    const inst = g.attributes.iA, src = inst || g.attributes.position, step = inst ? 4 : 3, out = new Float32Array(src.count);
    for (let i = 0; i < src.count; i++) out[i] = path.nearest(src.array[i * step], src.array[i * step + 2], 8)?.s ?? -1e9;
    return (g.userData.hostS = out);
  };
  const paintMesh = (o, ranges) => o.traverse(q => { const h = q.geometry?.attributes.host; if (h && ranges.length) { const S = keyOf(q.geometry); paintHost(h, i => S[i], ranges); } });

  function buildSlabs() {
    const pieces = [], seed = K.seed * 17, tops = [];
    for (let s = 0.2, i = 0; s < path.length - 0.2; i++) {
      const w = K.spacing * (0.7 + 0.6 * rnd(i, 0, seed)), sc = s + w / 2; s += w + 0.02 + 0.08 * rnd(i, 1, seed);
      if (sc > path.length) break;
      const p = path.at(sc), y = heightAt(p.x, p.z), h = K.height * (0.8 + 0.4 * rnd(i, 2, seed));
      const lean = (rnd(i, 3, seed) - 0.5) * 0.14 * K.lean, roll = (rnd(i, 4, seed) - 0.5) * 0.08 * K.lean;
      if (rnd(i, 5, seed) < brokenAt(sc) * 0.15) continue;
      pieces.push([p.x, y + (h - 0.3) / 2, p.z, Math.atan2(-p.tz, p.tx) + (rnd(i, 6, seed) - 0.5) * 0.1, w, h + 0.3, K.slabThick * (0.8 + 0.4 * rnd(i, 7, seed)), 4, lean, roll, rnd(i, 8, seed), 0]);
      tops.push({ p, y, h });
    }
    // wire strands twisted along the slabs (Welsh slate fences)
    for (let r = 0; r < K.rails; r++) for (let i = 0; i < tops.length - 1; i++) {
      const a = tops[i], b = tops[i + 1], t = (r + 1) / (K.rails + 1) * 0.9, o = K.slabThick * 0.6;
      pieces.push(span([a.p.x + a.p.nx * o, a.y + a.h * t, a.p.z + a.p.nz * o], [b.p.x + b.p.nx * o, b.y + b.h * t, b.p.z + b.p.nz * o], 0.003, 0.003, 2, 0));
    }
    const m = instancedPieces(pieces, template, woodMat()); m.name = 'fence-slabs';
    return m;
  }
  function buildWood() {
    if (kind === 'slab') return buildSlabs();
    const pieces = [], seed = K.seed * 17, n = Math.max(2, Math.round(path.length / K.spacing) + 1);
    const posts = [];
    for (let i = 0; i < n; i++) {
      const s = Math.min(path.length, i * path.length / (n - 1) + (i > 0 && i < n - 1 ? (rnd(i, 0, seed) - 0.5) * K.spacing * 0.15 : 0));
      const p = path.at(s), y = heightAt(p.x, p.z);
      const lx = (rnd(i, 1, seed) - 0.5) * 0.12 * K.lean, lz = (rnd(i, 2, seed) - 0.5) * 0.12 * K.lean;
      const h = K.height * (0.97 + 0.08 * rnd(i, 3, seed));
      posts.push({ p, y, h, lx, lz, s });
    }
    const top = (q, t) => [q.p.x + Math.cos(Math.atan2(q.p.tz, q.p.tx)) * 0 + (q.lx * q.p.tx - q.lz * q.p.nx) * t, q.y + t, q.p.z + (q.lx * q.p.tz - q.lz * q.p.nz) * t];
    const thick = kind === 'barbed' ? 0.085 : kind === 'wattle' ? 0.06 : 0.11;
    for (const [i, q] of posts.entries()) {
      const yaw = Math.atan2(-q.p.tz, q.p.tx);
      // post: sunk 0.3 m, leaning
      const yc = q.y + (q.h - 0.3) / 2;
      pieces.push([q.p.x + (q.lx * q.p.tx - q.lz * q.p.nx) * (q.h / 2), yc, q.p.z + (q.lx * q.p.tz - q.lz * q.p.nz) * (q.h / 2), yaw + (rnd(i, 4, seed) - 0.5) * 0.3, thick, q.h + 0.3, thick * 0.9, 0, q.lz, q.lx, rnd(i, 5, seed), 0]);
    }
    for (let i = 0; i < posts.length - 1; i++) {
      const a = posts[i], b = posts[i + 1];
      if (kind === 'postrail' || kind === 'picket') {
        for (let r = 0; r < K.rails; r++) {
          const t = kind === 'picket' ? [0.25, 0.75][r] ?? 0.5 : (r + 0.8) / (K.rails + 0.3);
          const ha = top(a, a.h * t), hb = top(b, b.h * t);
          const off = 0.07;
          const pa = [ha[0] + a.p.nx * off, ha[1], ha[2] + a.p.nz * off], pb = [hb[0] + b.p.nx * off, hb[1], hb[2] + b.p.nz * off];
          const br = rnd(i, r + 10, seed);
          if (br < brokenAt(a.s) * 0.25) continue;                                 // missing
          if (br < brokenAt(a.s) * 0.45) { pb[1] = heightAt(pb[0], pb[2]) + 0.05; }  // one end fallen to the ground
          pieces.push(span(pa, pb, 0.04, kind === 'picket' ? 0.07 : 0.09, 0, rnd(i, r + 20, seed), 0, 0.12));
        }
        if (kind === 'picket') {
          const nP = Math.max(1, Math.round(Math.hypot(b.p.x - a.p.x, b.p.z - a.p.z) / 0.14));
          for (let k = 1; k < nP; k++) {
            const t = k / nP, s = a.s + (b.s - a.s) * t, p = path.at(s), y = heightAt(p.x, p.z), h = K.height * (0.93 + 0.05 * rnd(i * 50 + k, 1, seed));
            if (rnd(i * 50 + k, 2, seed) < brokenAt(s) * 0.08) continue;
            const off = 0.11, ln = (rnd(i * 50 + k, 3, seed) - 0.5) * 0.08 * K.lean;
            pieces.push([p.x + p.nx * off, y + (h - 0.05) / 2, p.z + p.nz * off, Math.atan2(-p.tz, p.tx), 0.075, h + 0.05, 0.02, 0, 0, ln, rnd(i * 50 + k, 4, seed), 0]);
          }
        }
      } else if (kind === 'barbed') {
        for (let r = 0; r < K.rails; r++) {
          const t = (r + 1) / (K.rails + 0.15) * 0.96;
          const ha = top(a, a.h * t), hb = top(b, b.h * t);
          const sag = rnd(i, r + 30, seed) < brokenAt(a.s) ? 0.12 : 0.015;
          const mid = [(ha[0] + hb[0]) / 2, (ha[1] + hb[1]) / 2 - sag, (ha[2] + hb[2]) / 2];
          pieces.push(span(ha, mid, 0.003, 0.003, 2, 0), span(mid, hb, 0.003, 0.003, 2, 0));
          // barbs: small crossed pieces every 13 cm
          const L = Math.hypot(hb[0] - ha[0], hb[2] - ha[2]), nb = Math.floor(L / 0.13);
          for (let k = 1; k < nb; k++) {
            const t2 = k / nb, w = 4 * t2 * (1 - t2);
            const pt = [ha[0] + (hb[0] - ha[0]) * t2, ha[1] + (hb[1] - ha[1]) * t2 - sag * w, ha[2] + (hb[2] - ha[2]) * t2];
            pieces.push([...pt, rnd(k, r, seed) * 6.28, 0.03, 0.005, 0.005, 3, 0.8, rnd(k, r + 1, seed) * 3, 0, 0]);
          }
        }
      } else if (kind === 'wattle') {
        // a hurdle: upright sails, rods woven in and out between them
        const L = Math.hypot(b.p.x - a.p.x, b.p.z - a.p.z), nS = Math.max(3, Math.round(L / 0.22)), rods = Math.round(K.height / 0.045);
        const sails = [];
        for (let k = 0; k <= nS; k++) { const s = a.s + (b.s - a.s) * k / nS, p = path.at(s); sails.push({ p, y: heightAt(p.x, p.z), s }); }
        for (const [k, sl] of sails.entries()) if (k > 0 && k < nS) pieces.push([sl.p.x, sl.y + K.height / 2 - 0.05, sl.p.z, Math.atan2(-sl.p.tz, sl.p.tx), 0.025, K.height + 0.1, 0.025, 0, 0, 0, rnd(i, k, seed), 0]);
        for (let r = 0; r < rods; r++) {
          const y = 0.08 + r * 0.045 + (rnd(i, r, seed + 3) - 0.5) * 0.01, ph = (r + i) % 2;
          for (let k = 0; k < nS; k++) {
            const s0 = sails[k], s1 = sails[k + 1], o0 = ((k + ph) % 2 ? 1 : -1) * 0.022, o1 = -o0;
            const pa = [s0.p.x + s0.p.nx * o0, s0.y + y, s0.p.z + s0.p.nz * o0], pb = [s1.p.x + s1.p.nx * o1, s1.y + y, s1.p.z + s1.p.nz * o1];
            pieces.push(span(pa, pb, 0.022, 0.022, 0, rnd(i * 40 + k, r, seed), 0, 0.03));
          }
        }
      }
    }
    const m = instancedPieces(pieces, template, woodMat()); m.name = 'fence-wood';
    return m;
  }
  const woodMat = () => look.wood || (look.wood = woodMaterial(U, pixel));

  // ---- the hedge: swept leafy mass, laid stems at the foot, leaf cards near the camera, trees
  function buildHedge() {
    const out = new THREE.Group(), seed = K.seed * 17;
    const step = tier === 'phone' ? 0.8 : 0.45, rows = Math.max(2, Math.ceil(path.length / step) + 1), M = tier === 'phone' ? 9 : 15;
    const P = new Float32Array(rows * M * 3), idx = [];
    for (let r = 0; r < rows; r++) {
      const s = Math.min(path.length, r * step), p = path.at(s), base = heightAt(p.x, p.z) - 0.15;
      const H = K.height * (0.85 + 0.3 * fbm(s / 11, 1.3, seed)) , W = K.width * (0.8 + 0.4 * fbm(s / 8, 2.7, seed));
      for (let m = 0; m < M; m++) {
        const th = -Math.PI / 2 + Math.PI * m / (M - 1), sn = Math.sin(th), cs = Math.cos(th);
        let x = W / 2 * Math.sign(sn) * Math.pow(Math.abs(sn), 0.55), y = H * Math.pow(Math.max(0, cs), 0.45);
        // shaggy: push in and out with noise; a trimmed hedge stays close to the shape
        const wx = p.x + p.nx * x, wz = p.z + p.nz * x;
        const nn = (fbm(wx * 0.8 + y * 0.5, wz * 0.8 - y * 0.3, seed + 5) - 0.5) * (0.25 + 0.75 * K.ragged) * 0.9;
        const nx = Math.sign(sn) * Math.abs(sn), ny = cs;
        x += nx * nn; y += ny * nn * 1.2 + (m === 0 || m === M - 1 ? 0 : 0);
        if (m === 0 || m === M - 1) y = 0;
        const k = (r * M + m) * 3;
        P[k] = p.x + p.nx * x; P[k + 1] = base + y + (y > 0.3 ? 0.25 : y * 0.8); P[k + 2] = p.z + p.nz * x;
      }
    }
    for (let r = 0; r < rows - 1; r++) for (let m = 0; m < M - 1; m++) { const a = r * M + m, b = a + 1, c = a + M, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    addHost(g);
    leaf = look.leaf || (look.leaf = foliageMaterial(U));
    const mass = new THREE.Mesh(g, leaf); mass.castShadow = true; mass.receiveShadow = true; mass.name = 'hedge-mass';
    out.add(mass);
    // laid stems (pleachers) at the foot: thin wood pieces lying along the hedge at ~30 degrees
    const stems = [];
    for (let s = 0.4, i = 0; K.laid > 0.05 && s < path.length - 1.4; s += 0.55 / K.laid, i++) {
      const p = path.at(s), y = heightAt(p.x, p.z), off = (rnd(i, 0, seed) - 0.5) * K.width * 0.4, len = 1.2;
      const a = [p.x + p.nx * off, y + 0.08, p.z + p.nz * off], q = path.at(Math.min(path.length, s + len * 0.85));
      const b = [q.x + q.nx * off, y + 0.45 + rnd(i, 1, seed) * 0.25, q.z + q.nz * off];
      stems.push(span(a, b, 0.045, 0.045, 0, rnd(i, 2, seed)));
      // stakes every other metre
      if (K.laid > 0.75 && i % 2 === 0) stems.push([p.x, y + 0.55, p.z, 0, 0.05, 1.2, 0.05, 0, (rnd(i, 3, seed) - 0.5) * 0.1, (rnd(i, 4, seed) - 0.5) * 0.1, rnd(i, 5, seed), 0]);
    }
    if (stems.length) { const sm = instancedPieces(stems, template, woodMat()); sm.name = 'hedge-stems'; out.add(sm); }
    // hedgerow trees
    const trees = [];
    for (let c = 0; c * 50 < path.length; c++) if (rnd(c, 0, seed + 31) < K.trees) {
      const s = Math.min(path.length - 1, (c + 0.15 + 0.7 * rnd(c, 1, seed + 31)) * 50), p = path.at(s);
      trees.push({ x: p.x, z: p.z, y: heightAt(p.x, p.z), h: 6 + 6 * rnd(c, 2, seed + 31), r: rnd(c, 3, seed + 31), c });
    }
    for (const t of trees) out.add(makeTree(t, seed));
    return out;
  }
  const barkMat = () => woodMat();
  function makeTree(t, seed) {
    const tg = new THREE.Group(); tg.name = 'hedge-tree';
    const pieces = [], trunkH = t.h * 0.45;
    pieces.push([t.x, t.y + trunkH / 2 - 0.2, t.z, t.r * 6, 0.45 + t.h * 0.02, trunkH + 0.4, 0.42 + t.h * 0.02, 5, (t.r - 0.5) * 0.06, 0, t.r, 0]);
    const blobs = [];
    for (let b = 0; b < 5; b++) {
      const a = b / 5 * 6.283 + t.r * 3, up = 0.55 + 0.3 * rnd(t.c, b, seed + 41), len = t.h * (0.3 + 0.12 * rnd(t.c, b + 5, seed + 41));
      const s = [t.x, t.y + trunkH * (0.85 + 0.1 * b / 5), t.z], e = [s[0] + Math.cos(a) * len * (1 - up), s[1] + len * up, s[2] + Math.sin(a) * len * (1 - up)];
      pieces.push(span(s, e, 0.16, 0.16, 5, rnd(t.c, b + 9, seed + 41)));
      blobs.push([e[0], e[1] + 0.3, e[2], t.h * (0.22 + 0.08 * rnd(t.c, b + 13, seed + 41))]);
    }
    blobs.push([t.x, t.y + t.h * 0.8, t.z, t.h * 0.3]);
    tg.add(instancedPieces(pieces, template, barkMat()));
    const sphere = new THREE.SphereGeometry(1, 18, 12), pos = sphere.attributes.position, P = [], idx = [];
    let base = 0;
    for (const [bi, [x, y, z, r]] of blobs.entries()) {
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const n = 1 + 0.35 * (fbm(vx * 1.7 + bi * 3 + t.r * 9, vz * 1.7 + vy * 1.3, seed + 51) - 0.5) * 2;
        P.push(x + vx * r * n, y + vy * r * n * 0.8, z + vz * r * n);
      }
      for (let i = 0; i < sphere.index.count; i++) idx.push(sphere.index.array[i] + base);
      base += pos.count;
    }
    sphere.dispose();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    addHost(g);
    const crown = new THREE.Mesh(g, leaf); crown.castShadow = true; crown.receiveShadow = true; tg.add(crown);
    return tg;
  }
  // leaf cards on the hedge skin, made per 24 m chunk when near
  const cardQuad = new THREE.PlaneGeometry(1, 1);
  function hedgeCardChunk(c) {
    const list = [], seed = K.seed * 17, step = tier === 'phone' ? 0.22 : 0.11;
    for (let s = c.s0; s < Math.min(c.s1, path.length); s += step) {
      const p = path.at(s), i = Math.round(s / step);
      for (let k = 0; k < 3; k++) {
        const th = (rnd(i, k, seed + 61) - 0.5) * Math.PI * 0.95, sn = Math.sin(th);
        const H = K.height * (0.85 + 0.3 * fbm(s / 11, 1.3, K.seed * 17)), W = K.width * (0.8 + 0.4 * fbm(s / 8, 2.7, K.seed * 17));
        const x = W / 2 * Math.sign(sn) * Math.pow(Math.abs(sn), 0.55) * 1.02, y = H * Math.pow(Math.cos(th), 0.45) + 0.1;
        const wx = p.x + p.nx * x, wz = p.z + p.nz * x;
        const nn = (fbm(wx * 0.8 + y * 0.5, wz * 0.8 - y * 0.3, seed + 5) - 0.5) * (0.25 + 0.75 * K.ragged) * 0.9;
        const px = p.x + p.nx * (x + Math.sign(sn) * Math.abs(sn) * nn), pz = p.z + p.nz * (x + Math.sign(sn) * Math.abs(sn) * nn);
        list.push([px, heightAt(p.x, p.z) - 0.15 + y + Math.cos(th) * nn * 1.2 + (y > 0.3 ? 0.25 : 0), pz, rnd(i, k + 7, seed) * 6.28, 0.16 + 0.12 * rnd(i, k + 9, seed), (rnd(i, k + 11, seed) - 0.5) * 2.4, rnd(i, k + 13, seed), 0, 0, 0, 0, 0]);
      }
    }
    if (!list.length) return null;
    if (opts.lod) {
      // the service's kind: one for every hedge of this look (a quad, the leaf look, the instance's place, turn about up then the card's tilt, size and seed)
      const kind = look.cardKind || (look.cardKind = (opts.lod.lanesKinds ??= {}).cards ??= opts.lod.register('hedge-cards', { levels: [{ geometry: cardQuad.clone(), material: cardMaterial(U, opts.lod.nodes), maxPixels: Infinity }], impostor: null, far: null, castShadow: false, receiveShadow: true }));
      const ids = Array.from(kind.add(list.map(r => { const hy = r[3] / 2, hp = r[5] / 2, sy = Math.sin(hy), cy = Math.cos(hy), sp = Math.sin(hp), cp = Math.cos(hp); return { x: r[0], y: r[1], z: r[2], scale: r[4], seed: r[6], q: [cy * sp, sy * cp, -sy * sp, cy * cp] }; })));
      return { lodIds: ids, visible: true };
    }
    cards = look.cards || (look.cards = cardMaterial(U));
    const m = instancedPieces(list, cardQuad, cards, false); m.name = 'hedge-cards';
    return m;
  }

  function build() {
    for (const o of [...group.children]) { group.remove(o); o.traverse(q => q.geometry?.dispose()); }
    for (const c of cardChunks) if (c.mesh?.lodIds) look.cardKind?.remove(c.mesh.lodIds);
    cardChunks = [];
    if (kind === 'hedge') {
      group.add(buildHedge());
      for (let c = 0; c * 24 < path.length; c++) { const p = path.at(Math.min(path.length, (c + 0.5) * 24)); cardChunks.push({ s0: c * 24, s1: (c + 1) * 24, centre: new THREE.Vector3(p.x, heightAt(p.x, p.z), p.z), mesh: null }); }
    } else group.add(buildWood());
    paintMesh(group, hostRanges);
  }
  build();
  const cam = new THREE.Vector3();
  return {
    group, path, kind, knobs: K, uniforms: U,
    halfWidthAt: () => kind === 'hedge' ? K.width / 2 : kind === 'slab' ? K.slabThick / 2 : 0.06,
    // the host slot (HOST in lane.js): { tint, wetness, snow, moss } over { s0, s1 } of arc length, per piece, card or vertex
    setHost(v, where) { const r = { test: sRange(where), v }; hostRanges.push(r); if (kind !== 'hedge' && Object.keys(v).some(k => hostName(k) === 'damage')) build(); else paintMesh(group, [r]); },
    setAttributes(name, value, where) { this.setHost(asValues(name, value), where); },
    getHost: s => hostAt(hostRanges, s),
    hostAttributes: () => { const out = []; group.traverse(q => { if (q.geometry?.attributes.host) out.push(q.geometry.attributes.host); }); return out; },
    update(camera, renderer) {
      camera.getWorldPosition(cam);
      if (camera.isPerspectiveCamera) pixel.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / viewHeightPx(renderer, 1080);
      let built = 0;
      for (const c of cardChunks) {
        const v = cam.distanceTo(c.centre) < 60 * (opts.lod ? Math.max(0.3, opts.lod.knobs.quality * opts.lod.cull.U.bias.value) : 1);
        if (v && c.mesh === null && built < 4) { c.mesh = hedgeCardChunk(c) || false; if (c.mesh && !c.mesh.lodIds) { paintMesh(c.mesh, hostRanges); group.add(c.mesh); } built++; }
        if (c.mesh && !c.mesh.lodIds) c.mesh.visible = v;
      }
    },
    set(knobs = {}) {
      if (knobs.kind && knobs.kind !== kind) { kind = knobs.kind; K = knobValues(fenceKnobs, fenceKindDefaults[kind], knobs); U.pointed.value = kind === 'picket' ? 1 : 0; }
      else Object.assign(K, knobs);
      setUniforms(U, fenceKnobs, K);
      if (Object.keys(knobs).some(k => !['wood', 'leaf', 'leaf2', 'flower', 'paint', 'weather', 'lichen', 'glow', 'glowColour'].includes(k))) build();
    },
    dispose() {
      group.traverse(q => q.geometry?.dispose()); template.dispose(); cardQuad.dispose();
      for (const c of cardChunks) if (c.mesh?.lodIds) look.cardKind?.remove(c.mesh.lodIds);
      if (--look.users === 0) { look.wood?.dispose(); look.leaf?.dispose(); look.cards?.dispose(); looks.delete(lookKey); }
    },
  };
}

// ---------------------------------------------------------------- gates and stiles
// the host slot for a gate or stile as a whole (HOST in lane.js): setHost({ tint, wetness, snow, moss })
const wholeHost = mesh => {
  const ranges = [];
  return {
    setHost(v) { const r = { test: () => true, v }; ranges.push(r); paintHost(mesh.geometry.attributes.host, () => 0, [r]); },
    setAttributes(name, value) { this.setHost(asValues(name, value)); },
    getHost: () => hostAt(ranges, 0),
    hostAttributes: () => [mesh.geometry.attributes.host],
  };
};
// A five-bar gate hung on a stone or wooden post: heel, head, five bars, a diagonal brace, two hinges and a latch.
// `at` is the middle of the opening, `yaw` the direction along the wall, `width` the opening.
export function createGate(at, opts = {}) {
  const { heightAt, posts = 'stone', open = 0.25 } = opts;
  const K = knobValues(fenceKnobs, { weather: 0.6, lichen: 0.35, paint: 0 }, opts.knobs);
  const U = knobUniforms(fenceKnobs, K); U.pointed = uniform(0); U.slabShape = uniform(0);
  const pixel = uniform(0.001), mat = woodMaterial(U, pixel), template = boxTemplate();
  const group = new THREE.Group(); group.name = 'gate';
  const tx = Math.cos(at.yaw), tz = Math.sin(at.yaw), w = at.width ?? 3.6;
  const hingeX = at.x - tx * w / 2, hingeZ = at.z - tz * w / 2, closeX = at.x + tx * w / 2, closeZ = at.z + tz * w / 2;
  const yH = heightAt(hingeX, hingeZ), yC = heightAt(closeX, closeZ);
  const pieces = [];
  const postKind = posts === 'stone' ? 4 : 0, pw = posts === 'stone' ? 0.36 : 0.2, ph = posts === 'stone' ? 1.55 : 1.45;
  pieces.push([hingeX - tx * pw / 2, yH + ph / 2 - 0.2, hingeZ - tz * pw / 2, -at.yaw + 0.05, pw, ph + 0.2, pw * 0.9, postKind, 0.01, 0.02, 0.3, 0]);
  pieces.push([closeX + tx * pw / 2, yC + ph / 2 - 0.2, closeZ + tz * pw / 2, -at.yaw - 0.04, pw, ph + 0.2, pw * 0.9, postKind, -0.02, 0.01, 0.7, 0]);
  // the gate itself, swung open by `open` (0 shut .. 1 wide) about the hinge post
  const gw = w - 0.12, ang = at.yaw + open * Math.PI * 0.5, gx = Math.cos(ang), gz = Math.sin(ang);
  const base = Math.max(yH, yC) + 0.08;
  const P = (u, v) => [hingeX + gx * (0.06 + u), base + v, hingeZ + gz * (0.06 + u)];
  pieces.push(span(P(0, 0), P(0, 1.15), 0.09, 0.1, 0, 0.11, 0, 0.0));                  // heel (vertical, as a span)
  pieces.push(span(P(gw, 0), P(gw, 1.12), 0.07, 0.07, 0, 0.13));                       // head
  for (let b = 0; b < 5; b++) { const v = 0.12 + b * 0.24 - (b === 4 ? 0.02 : 0); pieces.push(span(P(0, v), P(gw, v), 0.035, b === 4 ? 0.09 : 0.075, 0, 0.2 + b * 0.1)); }
  pieces.push(span(P(0.05, 0.12), P(gw * 0.72, 1.08), 0.035, 0.07, 0, 0.71));          // brace
  pieces.push(span(P(gw * 0.36, 0.12), P(gw * 0.36, 1.08), 0.034, 0.07, 0, 0.73));     // upright
  for (const v of [0.25, 1.0]) pieces.push([...P(-0.02, v), -ang, 0.16, 0.025, 0.04, 2, 0, 0, 0, 0]);   // hinges
  pieces.push([...P(gw + 0.05, 1.0), -ang, 0.14, 0.03, 0.03, 2, 0, 0, 0, 0]);                           // latch
  const mesh = instancedPieces(pieces, template, mat); mesh.name = 'gate-wood';
  group.add(mesh);
  return { group, knobs: K, uniforms: U, update(camera, renderer) { if (camera.isPerspectiveCamera) pixel.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / viewHeightPx(renderer, 1080); }, set(k) { Object.assign(K, k); setUniforms(U, fenceKnobs, k); }, ...wholeHost(mesh), dispose() { mesh.geometry.dispose(); template.dispose(); mat.dispose(); } };
}
// A wooden step stile over a fence or low wall: two posts, a step and a top rail.
export function createStile(at, opts = {}) {
  const { heightAt } = opts;
  const K = knobValues(fenceKnobs, { weather: 0.7 }, opts.knobs);
  const U = knobUniforms(fenceKnobs, K); U.pointed = uniform(0); U.slabShape = uniform(0);
  const mat = woodMaterial(U, uniform(0.001)), template = boxTemplate();
  const tx = Math.cos(at.yaw), tz = Math.sin(at.yaw), nx = -tz, nz = tx, y = heightAt(at.x, at.z);
  const pieces = [];
  for (const s of [-0.45, 0.45]) pieces.push([at.x + tx * s, y + 0.55, at.z + tz * s, -at.yaw, 0.1, 1.4, 0.1, 0, 0, 0, 0.3 + s, 0]);
  for (const side of [-1, 1]) pieces.push(span([at.x - tx * 0.6 + nx * side * 0.3, y + 0.38, at.z - tz * 0.6 + nz * side * 0.3], [at.x + tx * 0.6 + nx * side * 0.3, y + 0.38, at.z + tz * 0.6 + nz * side * 0.3], 0.22, 0.05, 0, 0.5 + side * 0.1));
  pieces.push(span([at.x - tx * 0.55, y + 1.15, at.z - tz * 0.55], [at.x + tx * 0.55, y + 1.15, at.z + tz * 0.55], 0.07, 0.07, 0, 0.9));
  const mesh = instancedPieces(pieces, template, mat); mesh.name = 'stile';
  const group = new THREE.Group(); group.add(mesh);
  return { group, update() {}, set() {}, ...wholeHost(mesh), dispose() { mesh.geometry.dispose(); template.dispose(); mat.dispose(); } };
}
