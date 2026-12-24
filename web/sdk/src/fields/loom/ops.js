// ops.js: Loom's point operators. One entry per op: a type rule and the CPU twin. The TSL twin of every op is in emit.js under the same name; To add an op: here (type + cpu), emit.js, a builder in field.js, a test. OPS[op] = { type(inputTypes, params) -> 'float' | 'vec2' | 'vec3' | 'vec4', cpu(inputFns, params, inputTypes) -> (ctx) -> value } ctx = { p: [x, y, z], n: [x, y, z], uv: [u, v], t: seconds of field time, attrs: { name: value } } Noise seeds may be a number or a Param (live:
import { noised, fbmGrad, voronoi, curl, seedOffsets } from '../../attrs/noise.js';
import { pv } from './core.js';
import { emFieldCPU } from './em.js';

export const DIM = { float: 1, vec2: 2, vec3: 3, vec4: 4 };
const VT = (n) => ['float', 'float', 'vec2', 'vec3', 'vec4'][n];
const broadcast = (t) => VT(Math.max(...t.map((x) => DIM[x])));
const same = (t) => t[0];
const fixed = (v) => () => v;

const map2 = (a, b, f) => {
  if (typeof a === 'number' && typeof b === 'number') return f(a, b);
  if (typeof a === 'number') return b.map((y) => f(a, y));
  if (typeof b === 'number') return a.map((x) => f(x, b));
  return a.map((x, i) => f(x, b[i]));
};
const map1 = (a, f) => (typeof a === 'number' ? f(a) : a.map(f));
const bin = (f) => ({ type: broadcast, cpu: ([a, b]) => (c) => map2(a(c), b(c), f) });
const un = (f) => ({ type: same, cpu: ([a]) => (c) => map1(a(c), f) });
const len = (a) => Math.hypot(...a);
const sat = (x) => Math.min(1, Math.max(0, x));
const smooth = (e0, e1, x) => { const t = sat((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const soOf = (seed) => { if (typeof seed === 'number') { const so = seedOffsets(seed); return () => so; } return () => seedOffsets(pv(seed)); };
const XYZW = 'xyzw';

export const OPS = {
  const: { type: (_, p) => VT(typeof p.value === 'number' ? 1 : p.value.length), cpu: (_, p) => { const v = p.value; return () => v; } },
  param: { type: (_, p) => p.param.type, cpu: (_, p) => { const pr = p.param; return () => pr.value; } },
  position: { type: fixed('vec3'), cpu: () => (c) => c.p },
  normal: { type: fixed('vec3'), cpu: () => (c) => c.n },
  uv: { type: fixed('vec2'), cpu: () => (c) => c.uv },
  time: { type: fixed('float'), cpu: () => (c) => c.t },
  attr: { type: (_, p) => p.type, cpu: (_, p) => (c) => c.attrs[p.name] ?? (p.type === 'float' ? 0 : new Array(DIM[p.type]).fill(0)) },

  add: bin((a, b) => a + b), sub: bin((a, b) => a - b), mul: bin((a, b) => a * b), div: bin((a, b) => a / b),
  min: bin(Math.min), max: bin(Math.max), pow: bin((a, b) => Math.pow(a, b)),
  neg: un((x) => -x), abs: un(Math.abs), floor: un(Math.floor), fract: un((x) => x - Math.floor(x)), sin: un(Math.sin), cos: un(Math.cos),
  sqrt: un(Math.sqrt), exp: un(Math.exp), saturate: un(sat), oneMinus: un((x) => 1 - x),
  clamp: { type: same, cpu: ([a], p) => (c) => map1(a(c), (x) => Math.min(pv(p.hi), Math.max(pv(p.lo), x))) },
  mix: { type: (t) => broadcast([t[0], t[1]]), cpu: ([a, b, t]) => (c) => { const av = a(c); return map2(av, map2(map2(b(c), av, (y, x) => y - x), t(c), (d, s) => d * s), (x, y) => x + y); } },
  smoothstep: { type: same, cpu: ([a], p) => (c) => map1(a(c), (x) => smooth(pv(p.e0), pv(p.e1), x)) },
  remap: {
    type: same, cpu: ([a], p) => (c) => map1(a(c), (x) => {
      let t = (x - pv(p.inMin)) / (pv(p.inMax) - pv(p.inMin)); if (p.clamp) t = sat(t);
      return pv(p.outMin) + t * (pv(p.outMax) - pv(p.outMin));
    }),
  },
  threshold: { type: same, cpu: ([a], p) => (c) => map1(a(c), (x) => { const s = Math.max(pv(p.softness), 1e-6); return smooth(pv(p.level) - s, pv(p.level) + s, x); }) },
  swizzle: { type: (_, p) => VT(p.s.length), cpu: ([a], p) => { const idx = [...p.s].map((ch) => XYZW.indexOf(ch)); return (c) => { const v = a(c), arr = typeof v === 'number' ? [v, v, v, v] : v; return idx.length === 1 ? arr[idx[0]] : idx.map((i) => arr[i]); }; } },
  combine: { type: (t) => VT(t.reduce((s, x) => s + DIM[x], 0)), cpu: (ins) => (c) => ins.flatMap((f) => { const v = f(c); return typeof v === 'number' ? [v] : v; }) },
  dot: { type: fixed('float'), cpu: ([a, b]) => (c) => { const x = a(c), y = b(c); return x.reduce((s, v, i) => s + v * y[i], 0); } },
  cross: { type: fixed('vec3'), cpu: ([a, b]) => (c) => { const x = a(c), y = b(c); return [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; } },
  length: { type: fixed('float'), cpu: ([a]) => (c) => { const v = a(c); return typeof v === 'number' ? Math.abs(v) : len(v); } },
  normalize: { type: same, cpu: ([a]) => (c) => { const v = a(c), l = len(v) || 1; return v.map((x) => x / l); } },

  at: { type: (t) => t[0], cpu: ([f, pos]) => (c) => f({ ...c, p: pos(c) }) },
  gradient: {
    type: fixed('vec3'), cpu: ([f], p) => (c) => {
      const e = p.eps, q = c.p, g = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const a = q.slice(), b = q.slice(); a[k] += e; b[k] -= e; g[k] = (f({ ...c, p: a }) - f({ ...c, p: b })) / (2 * e); }
      return g;
    },
  },

  noise: { type: fixed('float'), cpu: ([p], o) => { const so = soOf(o.seed); return (c) => { const q = p(c); return noised(q[0], q[1], q[2], so())[0]; }; } },
  noiseD: { type: fixed('vec4'), cpu: ([p], o) => { const so = soOf(o.seed); return (c) => { const q = p(c); return noised(q[0], q[1], q[2], so()); }; } },
  fbm: { type: fixed('float'), cpu: ([p], o) => (c) => { const q = p(c); return fbmGrad(q[0], q[1], q[2], { seed: pv(o.seed), octaves: pv(o.octaves), lacunarity: pv(o.lacunarity), gain: pv(o.gain), kind: o.kind }); } },
  voronoi: { type: fixed('vec3'), cpu: ([p], o) => (c) => { const q = p(c); return voronoi(q[0], q[1], q[2], pv(o.seed), pv(o.jitter)); } },
  curl: { type: fixed('vec3'), cpu: ([p], o) => (c) => { const q = p(c); return curl(q[0], q[1], q[2], pv(o.seed)); } },
  colorRamp: {
    type: fixed('vec3'), cpu: ([x], p) => (c) => {
      const t = x(c), s = p.stops;
      if (t <= s[0][0]) return s[0].slice(1);
      for (let i = 1; i < s.length; i++) if (t <= s[i][0]) { const u = (t - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); return [1, 2, 3].map((k) => s[i - 1][k] + (s[i][k] - s[i - 1][k]) * u); }
      return s[s.length - 1].slice(1);
    },
  },
  layer: {
    type: fixed('float'), cpu: ([coord], p) => {
      const L = p.layer;
      return (c) => {
        if (!L.cpu) return 0;
        const q = coord(c), [x0, z0, x1, z1] = L.extent;
        const gx = Math.min(Math.max((q[0] - x0) / (x1 - x0), 0), 1) * (L.width - 1), gy = Math.min(Math.max((q[1] - z0) / (z1 - z0), 0), 1) * (L.height - 1);
        const ix = Math.min(Math.floor(gx), L.width - 2), iy = Math.min(Math.floor(gy), L.height - 2), fx = gx - ix, fy = gy - iy, d = L.cpu, w = L.width;
        const a = d[iy * w + ix], b = d[iy * w + ix + 1], cc = d[(iy + 1) * w + ix], e = d[(iy + 1) * w + ix + 1];
        return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + e * fx) * fy;
      };
    },
  },

  sdSphere: { type: fixed('float'), cpu: ([p], o) => (c) => len(p(c)) - pv(o.r) },
  sdBox: {
    type: fixed('float'), cpu: ([p], o) => (c) => {
      const q = p(c), r = pv(o.r, 0), d = q.map((x, i) => Math.abs(x) - o.b[i] + r);
      return Math.hypot(...d.map((x) => Math.max(x, 0))) + Math.min(Math.max(d[0], d[1], d[2]), 0) - r;
    },
  },
  sdTorus: { type: fixed('float'), cpu: ([p], o) => (c) => { const q = p(c); return Math.hypot(Math.hypot(q[0], q[2]) - pv(o.R), q[1]) - pv(o.r); } },
  sdCapsule: {
    type: fixed('float'), cpu: ([p], o) => (c) => {
      const q = p(c), a = o.a, b = o.b, pa = q.map((x, i) => x - a[i]), ba = b.map((x, i) => x - a[i]);
      const h = sat(pa.reduce((s, x, i) => s + x * ba[i], 0) / ba.reduce((s, x) => s + x * x, 0));
      return len(pa.map((x, i) => x - ba[i] * h)) - pv(o.r);
    },
  },
  sdCylinder: { type: fixed('float'), cpu: ([p], o) => (c) => { const q = p(c), dx = Math.hypot(q[0], q[2]) - pv(o.r), dy = Math.abs(q[1]) - pv(o.h); return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)); } },
  smin: { type: fixed('float'), cpu: ([a, b], o) => (c) => smin(a(c), b(c), pv(o.k)) },
  smax: { type: fixed('float'), cpu: ([a, b], o) => (c) => -smin(-a(c), -b(c), pv(o.k)) },
  twist: { type: fixed('vec3'), cpu: ([p], o) => (c) => { const q = p(c), a = pv(o.k) * q[1], s = Math.sin(a), co = Math.cos(a); return [co * q[0] - s * q[2], q[1], s * q[0] + co * q[2]]; } },
  bend: { type: fixed('vec3'), cpu: ([p], o) => (c) => { const q = p(c), a = pv(o.k) * q[0], s = Math.sin(a), co = Math.cos(a); return [co * q[0] - s * q[1], s * q[0] + co * q[1], q[2]]; } },
  rotateY: { type: fixed('vec3'), cpu: ([p], o) => (c) => { const q = p(c), s = Math.sin(pv(o.angle)), co = Math.cos(pv(o.angle)); return [co * q[0] + s * q[2], q[1], -s * q[0] + co * q[2]]; } },

  emField: { type: fixed('vec3'), cpu: ([p], o) => (c) => emFieldCPU(o.spec, p(c), c.t) },
};
