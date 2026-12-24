// noise-gradient.js: the gradient family as Fields. field.noise.gradient@1 scalar about -1..1: gradient noise (octaves 1) or its fbm, kind standard | ridged | billow field.noise.curl@1 vec3, divergence-free (grad n1 x grad n2, analytic derivatives, no finite differences) field.noise.voronoi@1 vec3 (F1, F2, the nearest cell's random 0..1), distances in lattice units JS twins are attrs/noise.js (the one CPU noise, flavour pcg); TSL twins are noise-pcg-tsl.js. Every seed is LIVE (a uniform: 0 new pipelines on a seed change), as are frequency, octaves (a runtime Loop), lacunarity, gain, jitter and offset; kind is structural. COORDINATE q = (p + offset) * frequency, as field.noise.fractal@1. PRECISION as there: the lattice hash is exact u32 on both sides, the blends differ by f32 rounding; keep |q| * lacunarity^(octaves-1) under ~1000 (object or tile-local coordinates).
import { defineField, registerField } from './field.js';
import { seedOffsets, noised, fbmGrad, voronoi, curl } from '../attrs/noise.js';
import { pcgNoise } from './noise-pcg-tsl.js';

const SEED = { type: 'int', default: 0, min: 0, max: 2147483647, words: 'which pattern' };
const FREQ = { type: 'number', default: 1, min: 0.001, max: 256, words: 'cells per unit of the space' };
const OFFSET = { type: 'vec3', default: [0, 0, 0], words: 'slide the pattern' };
const qJS = (p, P) => [(p[0] + P.offset[0]) * P.frequency, (p[1] + P.offset[1]) * P.frequency, (p[2] + P.offset[2]) * P.frequency];
const qTSL = (T, p, P) => T.vec3(p).add(P.offset).mul(P.frequency);

export const NOISE_GRADIENT = registerField(defineField({
  id: 'field.noise.gradient@1', version: 1, domain: 'volume', space: 'object', type: 'scalar', range: [-1, 1], reads: ['P'],
  words: 'smooth gradient noise, or layers of it: soft clouds, sharp ridges or round billows',
  params: {
    frequency: FREQ, octaves: { type: 'int', default: 4, min: 1, max: 8, words: 'layers of finer detail (1 is plain noise)' },
    lacunarity: { type: 'number', default: 2, min: 1, max: 4, words: 'how much finer each layer is' }, gain: { type: 'number', default: 0.5, min: 0, max: 1, words: 'how strong each finer layer is' },
    seed: SEED, offset: OFFSET, kind: { type: 'enum', default: 'standard', options: ['standard', 'ridged', 'billow'], words: 'clouds, ridges or billows' },
  },
  tsl: ({ T, p, params: P }) => pcgNoise(T).fbm(qTSL(T, p, P), { seed: P.seed, octaves: P.octaves, lacunarity: P.lacunarity, gain: P.gain, kind: P.kind }),
  js: ({ p, params: P }) => { const q = qJS(p, P); return fbmGrad(q[0], q[1], q[2], { seed: P.seed, octaves: P.octaves, lacunarity: P.lacunarity, gain: P.gain, kind: P.kind }); },
}));

export const NOISE_CURL = registerField(defineField({
  id: 'field.noise.curl@1', version: 1, domain: 'volume', space: 'object', type: 'vec3', range: [-4, 4], reads: ['P'],
  words: 'a swirling flow with no sources or sinks, for drift, wind, flow and warps',
  params: { frequency: FREQ, seed: SEED, offset: OFFSET },
  tsl: ({ T, p, params: P }) => pcgNoise(T).curl(qTSL(T, p, P), P.seed),
  js: ({ p, params: P }) => { const q = qJS(p, P); return curl(q[0], q[1], q[2], P.seed); },
}));

export const NOISE_VORONOI = registerField(defineField({
  id: 'field.noise.voronoi@1', version: 1, domain: 'volume', space: 'object', type: 'vec3', range: [0, 2], reads: ['P'],
  words: 'cells: the distance to the nearest and second nearest cell centre, and a random value per cell',
  params: { frequency: FREQ, seed: SEED, offset: OFFSET, jitter: { type: 'number', default: 1, min: 0, max: 1, words: '0 a regular grid, 1 fully random cells' } },
  tsl: ({ T, p, params: P }) => { const N = pcgNoise(T); return N.voronoi(qTSL(T, p, P), N.seedNode(P.seed), T.float(P.jitter)); },
  js: ({ p, params: P }) => { const q = qJS(p, P); return voronoi(q[0], q[1], q[2], P.seed, P.jitter); },
}));

export { seedOffsets, noised };
