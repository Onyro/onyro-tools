// field.js: LOOM, the field graph. A Loom node is an immutable, serialisable node in a graph of point operators (ops.js). It knows nothing about three.js. Two back-ends read the same graph: compileCPU() here (the deterministic reference: tests, the planner, CPU sampling) and emitTSL() in emit.js (materials, vertex stages, compute). To the rest of the app a Loom graph is ONE Field of the contract (../field.js): wrap.js defineLoomField gives it an id loom.<name>@N, a version, params and C18 names. Domain inputs (supplied by the binding): position vec3 the sample position in the binding's space (object space by default, metres) normal vec3 the unit surface normal (0, 1, 0 for volumes and grids) uv vec2 the surface uv, or (0, 0) time float seconds of field time, owned by the scene's one clock (never a second clock) attr(n) any a named per-sample attribute (curvature, flow...); names follow sdk/src/attrs/registry.js Field:.add.sub.mul.div.min.max.pow.neg.abs.floor.fract.sin.cos.sqrt.exp.saturate.oneMinus.clamp.mix.smoothstep.remap.threshold.x.y.z.w.swizzle.dot.cross.length.normalize.at(position).warp(offset, amount).gradient(eps).toJSON() F: const param position normal uv time attr vec2 vec3 vec4 mix min max noise noiseD fbm voronoi curl colorRamp layer emField compileCPU(field) -> (ctx) -> value; makeCtx(p, extra); sampleScalar(field, positions, o) serialize(field) -> { format: 'gl-field@1', root, nodes } (shared nodes once, Params as { $param, value }, layers as { $layer... }); deserialize(json, env) collectParams(field) the live Params; structureKey(field) what forces a recompile (ops and constants, not Param values)
import { OPS } from './ops.js';
import { Param, LayerRef, pv, typeOfValue } from './core.js';
export { Param, LayerRef, pv, typeOfValue };

export class Field {
  constructor(op, inputs = [], params = {}) {
    const def = OPS[op];
    if (!def) throw new Error(`loom: unknown op "${op}"`);
    this.op = op; this.inputs = inputs; this.params = params;
    this.type = def.type(inputs.map((i) => i.type), params);
  }
  add(b) { return new Field('add', [this, lift(b)]); }
  sub(b) { return new Field('sub', [this, lift(b)]); }
  mul(b) { return new Field('mul', [this, lift(b)]); }
  div(b) { return new Field('div', [this, lift(b)]); }
  min(b) { return new Field('min', [this, lift(b)]); }
  max(b) { return new Field('max', [this, lift(b)]); }
  pow(b) { return new Field('pow', [this, lift(b)]); }
  neg() { return new Field('neg', [this]); }
  abs() { return new Field('abs', [this]); }
  floor() { return new Field('floor', [this]); }
  fract() { return new Field('fract', [this]); }
  sin() { return new Field('sin', [this]); }
  cos() { return new Field('cos', [this]); }
  sqrt() { return new Field('sqrt', [this]); }
  exp() { return new Field('exp', [this]); }
  saturate() { return new Field('saturate', [this]); }
  oneMinus() { return new Field('oneMinus', [this]); }
  clamp(lo, hi) { return new Field('clamp', [this], { lo, hi }); }
  mix(b, t) { return new Field('mix', [this, lift(b), lift(t)]); }
  smoothstep(e0, e1) { return new Field('smoothstep', [this], { e0, e1 }); }
  /** Houdini's fit: (x - inMin) / (inMax - inMin) onto outMin..outMax */
  remap(inMin, inMax, outMin = 0, outMax = 1, clamp = true) { return new Field('remap', [this], { inMin, inMax, outMin, outMax, clamp }); }
  /** soft threshold: 0 below level - softness, 1 above level + softness */
  threshold(level, softness = 0) { return new Field('threshold', [this], { level, softness }); }
  get x() { return new Field('swizzle', [this], { s: 'x' }); }
  get y() { return new Field('swizzle', [this], { s: 'y' }); }
  get z() { return new Field('swizzle', [this], { s: 'z' }); }
  get w() { return new Field('swizzle', [this], { s: 'w' }); }
  swizzle(s) { return new Field('swizzle', [this], { s }); }
  dot(b) { return new Field('dot', [this, lift(b)]); }
  cross(b) { return new Field('cross', [this, lift(b)]); }
  length() { return new Field('length', [this]); }
  normalize() { return new Field('normalize', [this]); }
  /** this field with `position` replaced by another field (warp, transform, advection) */
  at(position) { return new Field('at', [this, position]); }
  /** domain warp: this(P + offset * amount) */
  warp(offset, amount = 1) { return this.at(F.position().add(offset.mul(amount))); }
  /** central-difference gradient of a scalar field (6 evaluations) */
  gradient(eps = 1e-3) { return new Field('gradient', [this], { eps }); }
  toJSON() { return serialize(this); }
}

export function lift(x) { return x instanceof Field ? x : new Field('const', [], { value: x }); }

function scalePos(p, freq, offset) {
  let q = p;
  if (offset) q = q.add(offset);
  if (freq !== undefined && freq !== 1) q = q.mul(typeof freq === 'number' ? freq : F.param(freq));
  return q;
}

export const F = {
  const: (v) => new Field('const', [], { value: v }),
  param: (p) => new Field('param', [], { param: p }),
  position: () => new Field('position'),
  normal: () => new Field('normal'),
  uv: () => new Field('uv'),
  time: () => new Field('time'),
  attr: (name, type = 'float') => new Field('attr', [], { name, type }),
  vec2: (a, b) => new Field('combine', [lift(a), lift(b)]),
  vec3: (a, b, c) => new Field('combine', [lift(a), lift(b), lift(c)]),
  vec4: (a, b, c, d) => new Field('combine', [lift(a), lift(b), lift(c), lift(d)]),
  mix: (a, b, t) => lift(a).mix(b, t),
  min: (a, b) => lift(a).min(b),
  max: (a, b) => lift(a).max(b),
  noise: (o = {}, p = F.position()) => new Field('noise', [scalePos(p, o.freq, o.offset)], { seed: o.seed ?? 0 }),
  noiseD: (o = {}, p = F.position()) => new Field('noiseD', [scalePos(p, o.freq)], { seed: o.seed ?? 0 }),
  fbm: (o = {}, p = F.position()) => new Field('fbm', [scalePos(p, o.freq, o.offset)], { seed: o.seed ?? 0, octaves: o.octaves ?? 5, lacunarity: o.lacunarity ?? 2.0, gain: o.gain ?? 0.5, kind: o.kind ?? 'standard' }),
  /** vec3(F1, F2, cell random) */
  voronoi: (o = {}, p = F.position()) => new Field('voronoi', [scalePos(p, o.freq)], { seed: o.seed ?? 0, jitter: o.jitter ?? 1 }),
  curl: (o = {}, p = F.position()) => new Field('curl', [scalePos(p, o.freq)], { seed: o.seed ?? 0 }),
  colorRamp: (x, stops) => new Field('colorRamp', [x], { stops }),
  layer: (layer, coord = F.position().swizzle('xz')) => new Field('layer', [coord], { layer }),
  /** an EM-style vector field (em.js spec) */
  emField: (spec, p = F.position()) => new Field('emField', [p], { spec }),
};
export const emField = F.emField;
export const emStrength = (b) => b.length();
export const emDirection = (b) => b.normalize();

// ------------------------------------------------------------------------------------------------ the CPU back-end
export function compileCPU(field) {
  const memo = new Map();
  const build = (f) => { let fn = memo.get(f); if (!fn) { fn = OPS[f.op].cpu(f.inputs.map(build), f.params, f.inputs.map((i) => i.type)); memo.set(f, fn); } return fn; };
  return build(field);
}
export function makeCtx(p = [0, 0, 0], extra = {}) { return { p, n: extra.n ?? [0, 1, 0], uv: extra.uv ?? [0, 0], t: extra.t ?? 0, attrs: extra.attrs ?? {} }; }
export function sampleScalar(field, positions, opts = {}) {
  const fn = compileCPU(field), n = positions.length / 3, out = new Float32Array(n), ctx = makeCtx([0, 0, 0], { t: opts.t ?? 0 });
  for (let i = 0; i < n; i++) {
    ctx.p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    if (opts.normals) ctx.n = [opts.normals[i * 3], opts.normals[i * 3 + 1], opts.normals[i * 3 + 2]];
    out[i] = fn(ctx);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ gl-field@1
export function serialize(root) {
  const ids = new Map(), nodes = [];
  const visit = (f) => {
    if (ids.has(f)) return ids.get(f);
    const inputs = f.inputs.map(visit), params = {};
    for (const [k, v] of Object.entries(f.params)) params[k] = encodeParam(v);
    nodes.push({ op: f.op, inputs, params }); ids.set(f, nodes.length - 1); return nodes.length - 1;
  };
  const r = visit(root);
  return { format: 'gl-field@1', root: r, nodes };
}
function encodeParam(v) {
  if (v instanceof Param) return { $param: v.name, value: v.value };
  if (v instanceof LayerRef) return { $layer: v.id, width: v.width, height: v.height, extent: v.extent };
  if (Array.isArray(v)) return v.map(encodeParam);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encodeParam(x)]));
  return v;
}
/** params with the same name share one Param (pass env.params to bind live ones) */
export function deserialize(json, env = {}) {
  if (json?.format !== 'gl-field@1') throw new Error('loom: unsupported graph format ' + json?.format);
  const params = env.params ?? new Map(), layers = env.layers ?? new Map();
  const decode = (v) => {
    if (v && typeof v === 'object' && '$param' in v) { let p = params.get(v.$param); if (!p) { p = new Param(v.$param, v.value); params.set(v.$param, p); } return p; }
    if (v && typeof v === 'object' && '$layer' in v) { let l = layers.get(v.$layer); if (!l) { l = new LayerRef(v.$layer, v.width, v.height, v.extent); layers.set(v.$layer, l); } return l; }
    if (Array.isArray(v)) return v.map(decode);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
    return v;
  };
  const built = [];
  for (const n of json.nodes) built.push(new Field(n.op, n.inputs.map((i) => built[i]), decode(n.params)));
  return built[json.root];
}
export function collectParams(root) {
  const out = new Set(), seen = new Set();
  const scan = (v) => { if (v instanceof Param) out.add(v); else if (Array.isArray(v)) v.forEach(scan); else if (v && typeof v === 'object' && !(v instanceof LayerRef)) Object.values(v).forEach(scan); };
  const visit = (f) => { if (seen.has(f)) return; seen.add(f); scan(f.params); f.inputs.forEach(visit); };
  visit(root);
  return [...out];
}
export function structureKey(root) {
  return JSON.stringify(serialize(root), (_k, v) => (v && typeof v === 'object' && '$param' in v ? { $param: v.$param } : v));
}
