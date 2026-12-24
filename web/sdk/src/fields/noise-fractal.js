// noise-fractal.js: field.noise.fractal@1, the first real Field (field.js). Fractal value noise, written once in TSL, with its JS twin being the one CPU noise (sdk/src/attrs/noise.js: HASHES.attr, noise3, fractal), so the planner, the checks and the GPU agree. CONVENTIONS (proof A holds them to 1e-4 between material, compute and JS): SEED an int 0..2^31-1. The lattice hash is HASHES.attr: integer multiplies and xor-shifts mod 2^32 (Math.imul in JS, u32 in WGSL), so every lattice value is bit-exact on both sides. A new seed is a uniform, not a new shader. Seed 0 is a valid seed, not "no seed". COORDINATE q = (p + offset) * frequency, with p in the field's declared space (object by default: the caller passes positionLocal, or world, uv...). Octave k samples q * lacunarity^k + k * (17.31, 5.17, 9.73) (the offsets stop octaves lining up at the origin), exactly as attrs/noise.js fractal. PRECISION the GPU works in f32, the JS twin in f64. The lattice is exact; the blend differs by about 1e-7 while |q| * lacunarity^(octaves-1) stays under ~1000 (f32 keeps about 1e-4 of fraction there). For bigger worlds pass object or tile-local coordinates, never raw kilometres of world space. VALUE a scalar in 0..1: fbm (the plain sum), turbulence (folded, billows), ridged (sharp ridges); the sum is divided by the sum of the amplitudes. LIVE frequency, octaves, lacunarity, gain, seed, offset are uniforms; `type` is structural (a new type is a new shader).
import { defineField, registerField } from './field.js';
import { HASHES, noise3, fractal } from '../attrs/noise.js';

const OCT_OFF = [17.31, 5.17, 9.73];

/** the TSL lattice hash, HASHES.attr in u32: (ix, iy, iz) ints, s = seed * 0x9E3779B1 as u32 -> 0..1 */
function hashTSL(T, ix, iy, iz, s) {
  const u = (x) => T.uint(x);
  let h = u(ix).mul(u(374761393)).add(u(iy).mul(u(668265263))).add(u(iz).mul(u(0x2545F491))).add(s);
  h = h.bitXor(h.shiftRight(u(13))).mul(u(1274126177));
  h = h.bitXor(h.shiftRight(u(16))).mul(u(0x85EBCA6B));
  return T.float(h.bitXor(h.shiftRight(u(13)))).div(4294967296.0);
}

/** one TSL function per (T): the 3D value noise of attrs/noise.js noise3, 0..1 */
const NOISE3 = new WeakMap();
function noise3TSL(T) {
  if (NOISE3.has(T)) return NOISE3.get(T);
  const fn = T.Fn(([q, s]) => {
    const i = T.floor(q).toVar(), fr = q.sub(i), w = fr.mul(fr).mul(T.float(3).sub(fr.mul(2))).toVar();
    const ix = T.int(i.x).toVar(), iy = T.int(i.y).toVar(), iz = T.int(i.z).toVar(), one = T.int(1);
    const c = (dx, dy, dz) => hashTSL(T, dx ? ix.add(one) : ix, dy ? iy.add(one) : iy, dz ? iz.add(one) : iz, s);
    const x00 = T.mix(c(0, 0, 0), c(1, 0, 0), w.x), x10 = T.mix(c(0, 1, 0), c(1, 1, 0), w.x);
    const x01 = T.mix(c(0, 0, 1), c(1, 0, 1), w.x), x11 = T.mix(c(0, 1, 1), c(1, 1, 1), w.x);
    return T.mix(T.mix(x00, x10, w.y), T.mix(x01, x11, w.y), w.z);
  });
  NOISE3.set(T, fn); return fn;
}

export const NOISE_FRACTAL = registerField(defineField({
  id: 'field.noise.fractal@1', version: 1, domain: 'volume', space: 'object', type: 'scalar', range: [0, 1], reads: ['P'],
  words: 'a soft random pattern in 3D at a size you choose: fbm clouds, turbulence billows or ridges',
  params: {
    frequency: { type: 'number', default: 1, min: 0.001, max: 256, words: 'cells per unit of the space' },
    octaves: { type: 'int', default: 4, min: 1, max: 8, words: 'layers of finer detail' },
    lacunarity: { type: 'number', default: 2, min: 1, max: 4, words: 'how much finer each layer is' },
    gain: { type: 'number', default: 0.5, min: 0, max: 1, words: 'how strong each finer layer is' },
    seed: { type: 'int', default: 0, min: 0, max: 2147483647, words: 'which pattern' },
    offset: { type: 'vec3', default: [0, 0, 0], words: 'slide the pattern' },
    type: { type: 'enum', default: 'fbm', options: ['fbm', 'turbulence', 'ridged'], words: 'clouds, billows or ridges' },
  },
  tsl({ T, p, params: P }) {
    const n3 = noise3TSL(T), kind = P.type;
    return T.Fn(() => {
      const q = T.vec3(p).add(P.offset).mul(P.frequency).toVar();
      const s = T.uint(T.int(P.seed)).mul(T.uint(0x9E3779B1)).toVar();
      const sum = T.float(0).toVar(), amp = T.float(1).toVar(), norm = T.float(0).toVar(), f = T.float(1).toVar();
      T.Loop({ start: T.int(0), end: T.int(P.octaves), type: 'int', condition: '<' }, ({ i }) => {
        const n = n3(q.mul(f).add(T.vec3(...OCT_OFF).mul(T.float(i))), s).toVar();
        if (kind === 'turbulence') n.assign(T.abs(n.mul(2).sub(1)));
        else if (kind === 'ridged') { n.assign(T.float(1).sub(T.abs(n.mul(2).sub(1)))); n.assign(n.mul(n)); }
        sum.addAssign(n.mul(amp)); norm.addAssign(amp); amp.mulAssign(P.gain); f.mulAssign(P.lacunarity);
      });
      return sum.div(norm);
    })();
  },
  js({ p, params: P }) {
    const n = noise3Of(P.seed), o = P.offset, fq = P.frequency;
    return fractal(n, (p[0] + o[0]) * fq, (p[1] + o[1]) * fq, (p[2] + o[2]) * fq, { type: P.type, octaves: P.octaves, lacunarity: P.lacunarity, gain: P.gain });
  },
}));

const N3 = new Map();
function noise3Of(seed) {
  let fn = N3.get(seed); if (fn) return fn;
  const h = HASHES.attr(seed); fn = (x, y, z) => noise3(x, y, z, h);
  if (N3.size > 64) N3.clear(); N3.set(seed, fn); return fn;
}
