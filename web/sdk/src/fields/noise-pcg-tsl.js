// noise-pcg-tsl.js: the TSL twin of the gradient family in sdk/src/attrs/noise.js (PCG3D hash, gradient noise with derivatives, fbm, voronoi, curl). Part of Loom (our field graph engine); One change for proof A: the SEED IS LIVE. here the offsets are computed in the shader from a seed node with the same u32 multiplies, so a uniform seed changes no pipeline. A plain number seed still folds to constants. The integer hash is bit-identical to the JS (u32 wraps the same as Math.imul); the blends differ by f32 rounding only. const N = pcgNoise(T) one set of TSL functions per three/tsl module (cached) N.seedNode(seed) a uvec3 of offsets from a number or an int/uint node N.noised(p, so) vec4(value, d/dx, d/dy, d/dz) N.fbm(p, { seed, octaves, lacunarity, gain, kind }) octaves a number (unrolled) or an int node (a runtime Loop); seed a number or a node N.voronoi(p, so, jitter) vec3(F1, F2, cell random); the 27 neighbours in a runtime Loop in the same order as the JS (z, then y, then x), R6 N.curl(p, seed) vec3, divergence-free
import { seedOffsets } from '../attrs/noise.js';

const CACHE = new WeakMap();
export function pcgNoise(T) {
  if (CACHE.has(T)) return CACHE.get(T);
  const U = (x) => T.uint(x >>> 0);
  const seedNode = (seed) => {
    if (typeof seed === 'number') { const s = seedOffsets(seed); return T.uvec3(U(s[0]), U(s[1]), U(s[2])); }
    const s = T.uint(seed);
    return T.uvec3(s.mul(U(0x9e3779b1)), s.bitXor(U(0x5bd1e995)).mul(U(0x85ebca6b)), s.add(U(0x27d4eb2f)).mul(U(0xc2b2ae35)));
  };
  const pcg3d = T.Fn(([input]) => {
    const v = T.uvec3(input).toVar();
    v.assign(v.mul(T.uvec3(U(1664525))).add(T.uvec3(U(1013904223))));
    v.x.addAssign(v.y.mul(v.z)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y));
    v.assign(v.bitXor(v.shiftRight(T.uvec3(U(16)))));
    v.x.addAssign(v.y.mul(v.z)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y));
    return v;
  }).setLayout({ name: 'gl_pcg3d', type: 'uvec3', inputs: [{ name: 'v', type: 'uvec3' }] });
  const hash01 = T.Fn(([cell, so]) => {
    const h = pcg3d(T.uvec3(cell).add(so));
    return T.vec3(h.shiftRight(T.uvec3(U(8)))).mul(1 / 16777215);
  }).setLayout({ name: 'gl_hash01', type: 'vec3', inputs: [{ name: 'cell', type: 'ivec3' }, { name: 'so', type: 'uvec3' }] });
  const noised = T.Fn(([p, so]) => {
    const i = T.ivec3(T.floor(p)).toVar(), f = p.sub(T.floor(p)).toVar();
    const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
    const du = f.mul(f).mul(30).mul(f.mul(f.sub(2)).add(1)).toVar();
    const g = (o) => hash01(i.add(T.ivec3(o[0], o[1], o[2])), so).mul(2).sub(1).toVar();
    const ga = g([0, 0, 0]), gb = g([1, 0, 0]), gc = g([0, 1, 0]), gd = g([1, 1, 0]), ge = g([0, 0, 1]), gf = g([1, 0, 1]), gg = g([0, 1, 1]), gh = g([1, 1, 1]);
    const va = T.dot(ga, f), vb = T.dot(gb, f.sub(T.vec3(1, 0, 0))), vc = T.dot(gc, f.sub(T.vec3(0, 1, 0))), vd = T.dot(gd, f.sub(T.vec3(1, 1, 0)));
    const ve = T.dot(ge, f.sub(T.vec3(0, 0, 1))), vf = T.dot(gf, f.sub(T.vec3(1, 0, 1))), vg = T.dot(gg, f.sub(T.vec3(0, 1, 1))), vh = T.dot(gh, f.sub(T.vec3(1, 1, 1)));
    const k0 = va.toVar(), k1 = vb.sub(va).toVar(), k2 = vc.sub(va).toVar(), k3 = ve.sub(va).toVar();
    const k4 = va.sub(vb).sub(vc).add(vd).toVar(), k5 = va.sub(vc).sub(ve).add(vg).toVar(), k6 = va.sub(vb).sub(ve).add(vf).toVar();
    const k7 = va.negate().add(vb).add(vc).sub(vd).add(ve).sub(vf).sub(vg).add(vh).toVar();
    const g1 = gb.sub(ga), g2 = gc.sub(ga), g3 = ge.sub(ga), g4 = ga.sub(gb).sub(gc).add(gd), g5 = ga.sub(gc).sub(ge).add(gg), g6 = ga.sub(gb).sub(ge).add(gf);
    const g7 = ga.negate().add(gb).add(gc).sub(gd).add(ge).sub(gf).sub(gg).add(gh);
    const value = k0.add(u.x.mul(k1)).add(u.y.mul(k2)).add(u.z.mul(k3)).add(u.x.mul(u.y).mul(k4)).add(u.y.mul(u.z).mul(k5)).add(u.z.mul(u.x).mul(k6)).add(u.x.mul(u.y).mul(u.z).mul(k7));
    const grad = ga.add(g1.mul(u.x)).add(g2.mul(u.y)).add(g3.mul(u.z)).add(g4.mul(u.x.mul(u.y))).add(g5.mul(u.y.mul(u.z))).add(g6.mul(u.z.mul(u.x))).add(g7.mul(u.x.mul(u.y).mul(u.z)))
      .add(du.mul(T.vec3(k1, k2, k3).add(u.yzx.mul(T.vec3(k4, k5, k6))).add(u.zxy.mul(T.vec3(k6, k4, k5))).add(u.yzx.mul(u.zxy).mul(k7))));
    return T.vec4(value, grad);
  }).setLayout({ name: 'gl_noised', type: 'vec4', inputs: [{ name: 'p', type: 'vec3' }, { name: 'so', type: 'uvec3' }] });
  const shape = (n, kind) => (kind === 'ridged' ? T.float(1).sub(n.abs()).pow(2).mul(2).sub(1) : kind === 'billow' ? n.abs().mul(2).sub(1) : n);
  function fbm(p, o) {
    const kind = o.kind ?? 'standard', lac = o.lacunarity ?? 2, gain = o.gain ?? 0.5;
    if (typeof o.octaves === 'number' && typeof o.seed === 'number' && typeof lac === 'number') {
      let sum = T.float(0), amp = T.float(1), norm = T.float(0), f = 1;
      for (let i = 0; i < o.octaves; i++) {
        const n = noised(p.mul(f), seedNode(o.seed + i * 101)).x;
        sum = sum.add(shape(n, kind).mul(amp)); norm = norm.add(amp); amp = amp.mul(gain); f *= lac;
      }
      return sum.div(norm);
    }
    return T.Fn(() => {
      const sum = T.float(0).toVar(), amp = T.float(1).toVar(), norm = T.float(0).toVar(), f = T.float(1).toVar(), s0 = T.uint(o.seed).toVar();
      T.Loop({ start: T.int(0), end: T.int(o.octaves), type: 'int', condition: '<' }, ({ i }) => {
        const n = noised(p.mul(f), seedNode(s0.add(T.uint(i).mul(U(101))))).x.toVar();
        sum.addAssign(shape(n, kind).mul(amp)); norm.addAssign(amp); amp.mulAssign(gain); f.mulAssign(lac);
      });
      return sum.div(norm);
    })();
  }
  const voronoi = T.Fn(([p, so, jitter]) => {
    const i = T.ivec3(T.floor(p)).toVar(), f1 = T.float(1e9).toVar(), f2 = T.float(1e9).toVar(), id = T.float(0).toVar();
    T.Loop({ start: T.int(0), end: T.int(27), type: 'int', condition: '<' }, ({ i: k }) => {
      const c = i.add(T.ivec3(k.mod(3).sub(1), k.div(3).mod(3).sub(1), k.div(9).sub(1))).toVar(), h = hash01(c, so).toVar();
      const fp = T.vec3(c).add(0.5).add(h.sub(0.5).mul(jitter));
      const d = T.sqrt(T.dot(fp.sub(p), fp.sub(p))).toVar();
      f2.assign(T.min(f2, T.max(f1, d)));
      id.assign(T.select(d.lessThan(f1), h.x.mul(0.5).add(h.y.mul(0.25)).add(h.z.mul(0.25)), id));
      f1.assign(T.min(f1, d));
    });
    return T.vec3(f1, f2, id);
  }).setLayout({ name: 'gl_voronoi', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }, { name: 'so', type: 'uvec3' }, { name: 'jitter', type: 'float' }] });
  const nextSeed = (seed) => (typeof seed === 'number' ? seed + 1 : T.uint(seed).add(U(1)));
  const curl = (p, seed) => {
    const a = noised(p, seedNode(seed)), b = noised(p.add(T.vec3(31.416, -47.853, 12.793)), seedNode(nextSeed(seed)));
    return T.cross(a.yzw, b.yzw);
  };
  const N = { seedNode, pcg3d, hash01, noised, fbm, voronoi, curl };
  CACHE.set(T, N); return N;
}
