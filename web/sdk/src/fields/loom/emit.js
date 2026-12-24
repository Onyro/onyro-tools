// emit.js: Loom graph -> TSL node graph, the GPU twin of compileCPU(). Our idiom: the three/tsl module is PASSED IN (emitTSL(T, field, binding)), so the graph and this file load without three.js in Node and in the planner. A binding says where the domain inputs come from in this shader stage (geometry attributes, varyings, storage buffers in compute); one graph compiles under any binding. binding = { position, normal, uv, time, attr(name, type), param?(Param, 'float' | 'int'), layer?(LayerRef) } param: how a live Param reaches the shader. Default: one uniform per Param (its onChange sets the uniform, never a recompile); the contract wrapper (wrap.js) passes the uniforms fieldNode made instead. Seeds go in as int uniforms: the PCG offsets are computed in the shader (noise-pcg-tsl.js), so a new seed is no new pipeline. geometryBinding(T, time, o) object-space rest position and normal from geometry attributes; rebind(b, over)
import { Param } from './core.js';
import { pcgNoise } from '../noise-pcg-tsl.js';

const UNI = new WeakMap();
function ownParam(T, p, as) {
  let m = UNI.get(T); if (!m) { m = new Map(); UNI.set(T, m); }
  const key = p.id + ':' + as; let n = m.get(key);
  if (!n) {
    const v = p.value;
    if (typeof v === 'number') { const u = as === 'int' ? T.uniform(Math.round(v), 'int') : T.uniform(v); p.onChange((nv) => { u.value = as === 'int' ? Math.round(nv) : nv; }); n = u; }
    else { const us = v.map((x) => T.uniform(x)); p.onChange((nv) => nv.forEach((x, i) => { us[i].value = x; })); n = [null, null, T.vec2, T.vec3, T.vec4][v.length](...us); }
    m.set(key, n);
  }
  return n;
}
const paramOf = (T, b, p, as = 'float') => (b.param ? b.param(p, as) : null) ?? ownParam(T, p, as);
const num = (T, b, x, fallback = 0) => (x === undefined ? T.float(fallback) : typeof x === 'number' ? T.float(x) : paramOf(T, b, x));
const seedOf = (T, b, s) => (s instanceof Param ? paramOf(T, b, s, 'int') : s);
const vecOf = (T, v) => (typeof v === 'number' ? T.float(v) : [null, null, T.vec2, T.vec3, T.vec4][v.length](...v));

export function geometryBinding(T, time, o = {}) {
  return { position: T.positionGeometry, normal: o.normalAttr ? T.attribute(o.normalAttr, 'vec3') : T.normalGeometry, uv: T.uv(), time, attr: (name, type) => T.attribute(name, type), label: 'geometry' };
}
export const rebind = (b, over) => ({ ...b, ...over });

const MEMO = new WeakMap();
export function emitTSL(T, field, b) {
  let memo = MEMO.get(b); if (!memo) { memo = new Map(); MEMO.set(b, memo); }
  const hit = memo.get(field); if (hit) return hit;
  const node = emitOp(T, field, b); memo.set(field, node); return node;
}

function emitOp(T, f, b) {
  const p = f.params, I = (k) => emitTSL(T, f.inputs[k], b), N = () => pcgNoise(T), n = (x, d) => num(T, b, x, d);
  switch (f.op) {
    case 'const': return vecOf(T, p.value);
    case 'param': return paramOf(T, b, p.param);
    case 'position': return b.position;
    case 'normal': return b.normal;
    case 'uv': return b.uv;
    case 'time': return b.time;
    case 'attr': return b.attr(p.name, p.type);
    case 'add': return I(0).add(I(1));
    case 'sub': return I(0).sub(I(1));
    case 'mul': return I(0).mul(I(1));
    case 'div': return I(0).div(I(1));
    case 'min': return T.min(I(0), I(1));
    case 'max': return T.max(I(0), I(1));
    case 'pow': return T.pow(I(0), I(1));
    case 'neg': return I(0).negate();
    case 'abs': return T.abs(I(0));
    case 'floor': return T.floor(I(0));
    case 'fract': return T.fract(I(0));
    case 'sin': return T.sin(I(0));
    case 'cos': return T.cos(I(0));
    case 'sqrt': return T.sqrt(I(0));
    case 'exp': return T.exp(I(0));
    case 'saturate': return T.saturate(I(0));
    case 'oneMinus': return T.float(1).sub(I(0));
    case 'clamp': return T.clamp(I(0), n(p.lo), n(p.hi));
    case 'mix': return T.mix(I(0), I(1), I(2));
    case 'smoothstep': return T.smoothstep(n(p.e0), n(p.e1), I(0));
    case 'remap': {
      let t = I(0).sub(n(p.inMin)).div(n(p.inMax).sub(n(p.inMin)));
      if (p.clamp) t = T.saturate(t);
      return n(p.outMin).add(t.mul(n(p.outMax).sub(n(p.outMin))));
    }
    case 'threshold': { const s = T.max(n(p.softness), 1e-6); return T.smoothstep(n(p.level).sub(s), n(p.level).add(s), I(0)); }
    case 'swizzle': { const x = I(0); return f.inputs[0].type === 'float' ? (p.s.length === 1 ? x : [T.vec2, T.vec3, T.vec4][p.s.length - 2](x)) : x[p.s]; }
    case 'combine': { const parts = f.inputs.map((_, k) => I(k)); return { float: T.float, vec2: T.vec2, vec3: T.vec3, vec4: T.vec4 }[f.type](...parts); }
    case 'dot': return T.dot(I(0), I(1));
    case 'cross': return T.cross(I(0), I(1));
    case 'length': return T.length(I(0));
    case 'normalize': { const v = I(0); return v.div(T.max(T.length(v), 1e-20)); }
    case 'at': return emitTSL(T, f.inputs[0], rebind(b, { position: I(1) }));
    case 'gradient': {
      const e = p.eps, q = b.position, g = [0, 1, 2].map((k) => {
        const d = T.vec3(k === 0 ? e : 0, k === 1 ? e : 0, k === 2 ? e : 0);
        return emitTSL(T, f.inputs[0], rebind(b, { position: q.add(d) })).sub(emitTSL(T, f.inputs[0], rebind(b, { position: q.sub(d) }))).div(2 * e);
      });
      return T.vec3(g[0], g[1], g[2]);
    }
    case 'noise': return N().noised(I(0), N().seedNode(seedOf(T, b, p.seed))).x;
    case 'noiseD': return N().noised(I(0), N().seedNode(seedOf(T, b, p.seed)));
    case 'fbm': return N().fbm(I(0), { seed: seedOf(T, b, p.seed), octaves: p.octaves instanceof Param ? paramOf(T, b, p.octaves, 'int') : p.octaves, lacunarity: p.lacunarity instanceof Param ? paramOf(T, b, p.lacunarity) : p.lacunarity, gain: n(p.gain), kind: p.kind });
    case 'voronoi': return N().voronoi(I(0), N().seedNode(seedOf(T, b, p.seed)), n(p.jitter));
    case 'curl': return N().curl(I(0), seedOf(T, b, p.seed));
    case 'colorRamp': {
      const s = p.stops, x = I(0); let c = T.vec3(s[0][1], s[0][2], s[0][3]);
      for (let i = 1; i < s.length; i++) c = T.mix(c, T.vec3(s[i][1], s[i][2], s[i][3]), T.saturate(x.sub(s[i - 1][0]).div(s[i][0] - s[i - 1][0])));
      return c;
    }
    case 'layer': return sampleLayer(T, p.layer, I(0), b);
    case 'sdSphere': return T.length(I(0)).sub(n(p.r));
    case 'sdBox': { const r = n(p.r, 0), d = T.abs(I(0)).sub(T.vec3(...p.b)).add(r); return T.length(T.max(d, 0)).add(T.min(T.max(d.x, T.max(d.y, d.z)), 0)).sub(r); }
    case 'sdTorus': { const q = I(0); return T.length(T.vec2(T.length(q.xz).sub(n(p.R)), q.y)).sub(n(p.r)); }
    case 'sdCapsule': {
      const a = T.vec3(...p.a), ba = T.vec3(...p.b).sub(a), pa = I(0).sub(a), h = T.saturate(T.dot(pa, ba).div(T.dot(ba, ba)));
      return T.length(pa.sub(ba.mul(h))).sub(n(p.r));
    }
    case 'sdCylinder': { const q = I(0), dx = T.length(q.xz).sub(n(p.r)), dy = T.abs(q.y).sub(n(p.h)); return T.min(T.max(dx, dy), 0).add(T.length(T.vec2(T.max(dx, 0), T.max(dy, 0)))); }
    case 'smin': case 'smax': {
      const sg = f.op === 'smax' ? -1 : 1, a = I(0).mul(sg), c = I(1).mul(sg), k = T.max(n(p.k), 1e-6), h = T.max(k.sub(T.abs(a.sub(c))), 0).div(k);
      return T.min(a, c).sub(h.mul(h).mul(k).mul(0.25)).mul(sg);
    }
    case 'twist': { const q = I(0), a = n(p.k).mul(q.y), s = T.sin(a), c = T.cos(a); return T.vec3(c.mul(q.x).sub(s.mul(q.z)), q.y, s.mul(q.x).add(c.mul(q.z))); }
    case 'bend': { const q = I(0), a = n(p.k).mul(q.x), s = T.sin(a), c = T.cos(a); return T.vec3(c.mul(q.x).sub(s.mul(q.y)), s.mul(q.x).add(c.mul(q.y)), q.z); }
    case 'rotateY': { const q = I(0), s = T.sin(n(p.angle)), c = T.cos(n(p.angle)); return T.vec3(c.mul(q.x).add(s.mul(q.z)), q.y, s.negate().mul(q.x).add(c.mul(q.z))); }
    case 'emField': return emFieldTSL(T, b, p.spec, I(0), b.time);
  }
  throw new Error(`loom emitTSL: no TSL for op "${f.op}"`);
}

/** a bilinear read of a node-centred grid held in a storage buffer (clamped border) */
export function sampleLayer(T, L, coord, b) {
  const buf = b.layer ? b.layer(L) : L.gpu?.read;
  if (!buf) throw new Error(`loom: layer "${L.id}" has no GPU buffer`);
  const [x0, z0, x1, z1] = L.extent, W = L.width, H = L.height;
  const gx = T.saturate(coord.x.sub(x0).div(x1 - x0)).mul(W - 1), gy = T.saturate(coord.y.sub(z0).div(z1 - z0)).mul(H - 1);
  const ix = T.min(T.int(T.floor(gx)), T.int(W - 2)), iy = T.min(T.int(T.floor(gy)), T.int(H - 2)), fx = gx.sub(T.float(ix)), fy = gy.sub(T.float(iy));
  const at = (dx, dy) => buf.element(iy.add(dy).mul(W).add(ix.add(dx)));
  return T.mix(T.mix(at(0, 0), at(1, 0), fx), T.mix(at(0, 1), at(1, 1), fx), fy);
}

function emFieldTSL(T, b, spec, p, t) {
  const n = (x) => num(T, b, x), N = pcgNoise(T), bl = Math.hypot(...spec.base) || 1;
  let out = T.vec3(spec.base[0] / bl, spec.base[1] / bl, spec.base[2] / bl).mul(n(spec.baseStrength));
  for (const s of spec.sources) {
    const c = s.orbit
      ? T.vec3(...s.position).add(T.vec3(T.cos(t.mul(s.orbit.speed).add(s.orbit.phase ?? 0)), 0, T.sin(t.mul(s.orbit.speed).add(s.orbit.phase ?? 0))).mul(s.orbit.radius))
      : T.vec3(...s.position);
    const r = p.sub(c), st = n(s.strength), e2 = (s.softening ?? 0.25) ** 2;
    if (s.kind === 'monopole') { const d2 = T.dot(r, r).add(e2); out = out.add(r.mul(st.div(d2.mul(T.sqrt(d2))))); }
    else if (s.kind === 'dipole') {
      const dir = s.direction ?? [0, 1, 0], dl = Math.hypot(...dir), m = T.vec3(...dir.map((x) => x / dl)).mul(st);
      const d2 = T.dot(r, r).add(e2), mr = T.dot(m, r).div(d2);
      out = out.add(r.mul(mr.mul(3)).sub(m).div(d2.mul(T.sqrt(d2))));
    } else {
      const dir = s.direction ?? [0, 1, 0], dl = Math.hypot(...dir), a = T.vec3(dir[0] / dl, dir[1] / dl, dir[2] / dl);
      const rp = r.sub(a.mul(T.dot(r, a))), d2 = T.dot(rp, rp);
      const k = s.kind === 'line' ? st.div(d2.add(e2)) : st.mul(T.exp(d2.negate().div((s.radius ?? 1) ** 2))).div(T.sqrt(d2.add(e2)));
      out = out.add(T.cross(a, rp).mul(k));
    }
  }
  if (spec.turbulence) { const tb = spec.turbulence; out = out.add(N.curl(p.mul(tb.freq).add(T.vec3(t.mul(tb.drift), 0, 0)), tb.seed).mul(n(tb.amount))); }
  for (const d of spec.disturbances ?? []) {
    const r = p.sub(T.vec3(...d.center)), w = T.exp(T.dot(r, r).negate().div(d.radius * d.radius)).mul(n(d.amount));
    out = out.add(N.curl(p.mul(d.freq).add(T.vec3(t.mul(0.05), 0, 0)), d.seed).mul(w));
  }
  return out;
}
