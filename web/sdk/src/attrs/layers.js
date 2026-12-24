// layers.js: ATTRIBUTE LAYERS, attrlayers/1. Steps 1 to 3: the pure-JS interpreter, no GPU, no THREE. A layer list is the stack format of sdk/src/shading/stack.js (a value, a noise, a remap, a ramp, masks, a blend, an amount) applied to ANY attribute on ANY domain, in order, like a chain of Houdini's attribute nodes. It is data: runLayers(spec, domains, ctx) -> report spec: one list or { format: 'attrlayers/1', lists: [list,...] }; domains: one domain, or { vertex, face, ground, instance,... } (a list names its domain) a list { attr: 'tint', domain: 'vertex', width: 3, on: <mask>, default: 1 | [1,1,1], clamp: [0, 1], remap: [...], layers: [layer,...] } attr names the attribute (an existing one is modified in place, a new one is made with `default`); width 1 (a float) or 3 (a vec3: tint) is read from the existing array, `width`, the layers (a vec3 value, a colour, a hue move) or the well-known names (tint is 3); `on` limits the elements (a hard mask: the others keep what they have); `clamp` and `remap` close the list a layer { op: 'set' | 'randomize' | 'noise' | 'ramp' | 'mask' | 'expr', name, blend, amount, remap: [...], mask: [mask,...] } set value: number | [r, g, b] | '#hex' (sRGB in, linear stored; space: 'linear' keeps hex raw) or from: <ref> randomize min, max (numbers or vec3), seed, per: 'element' | 'object' | 'group' (by: <ref>, the value quantised), dist: 'uniform' | 'gauss'; for a colour, hue (+-turns), sat (+-), val (+-, a share) move the value it has A STATELESS hash of (seed, key, channel), not a stream: a value never depends on the order of the elements or on which ones are on (the same element, the same value, in any subset) noise noise: { type: 'value' | 'perlin' | 'fbm' | 'turbulence' | 'ridged', scale (frequency) | size (wavelength, m), offset, seed, octaves, lacunarity, gain, axes: 'xz' | 'xyz', flavour }, out: [lo, hi] (the shared CPU noise, attrs/noise.js; the position is the element's own, its world position) ramp from: <ref>, stops: [[at, value | '#hex'],...], linear between, held beyond the ends (the stack's ramp) mask by: <ref | layer name | { geometry, within } | { expr } | { object } | { role }>, threshold | levels, feather, invert, within, combine: with the earlier mask layer (or `with: name`): a NAMED mask value for later layers (mask: ['name']); it changes nothing by itself expr expr: 'x_edge * 0.5 + wet' (the component expression language: compileExpr), over attribute names and x, y, z, height, up, i blend 'mix' (default) | add | subtract | multiply | screen | overlay | min | max | difference (the stack's); amount: number | <ref>, and every mask multiplies in: the weight of the blend remap [{ levels: [lo, hi, gamma, outLo, outHi] } | { threshold, soft } | { invert: true } | { mul, add } | { ramp: [[at, v]] } | { smoothstep: [a, b] } | { clamp: [lo, hi] },...] on the layer's value mask 'name' | '@attr' | { by | attr | ref | expr | geometry | object | role,... } (a list: they combine in order, multiply by default; combine: multiply | max | min | add | subtract | smooth) geometry: m = 1 at `within` metres and nearer, falling to 0 over `feather` metres inside that limit ("within 2 m of any wall": { geometry: 'role:wall', within: 2, feather: 0.5 }) ref '@height' (y) | '@x' '@y' '@z' | '@up' | '@index' | '@self' (the running value) | '@attr.NAME' or '@NAME' (an attribute of this domain, a vec3 gives its mean) | { distance: { to, max } } | { expr } | { layer } Domains (what a list writes into): arrayDomain (plain arrays: an instance table, a vertex table, a geometry's attributes), meshDomain(A, 'vertex' | 'face') (mesh-attributes.js, vec3 names included), gridDomain (a ground grid: the density and growth cells). Geometry for masks and distance ramps comes in ctx.geometries, { 'role:wall': pointsGeometry | meshGeometry | polylineGeometry | [..] }. The interpreter works in doubles per element and stores once at the end, so a list that re-expresses an old formula keeps its numbers to the last bit. An expression mask needs the expression compiler: import attrs/expr.js once (it registers the components' compileExpr) or pass ctx.compileExpr.
import { HASHES, noise2, noise3, fractal } from './noise.js';

export const FORMAT = 'attrlayers/1';
const WIDTH = { tint: 3 };
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const isRef = (v) => typeof v === 'string' && v[0] === '@';
const isVec = (v) => Array.isArray(v) || ArrayBuffer.isView(v);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const hexTo = (h, linear = true) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return linear ? s2l(c) : c; });
const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };

let EXPR = null;
/** register the expression compiler (attrs/expr.js does this with the components' compileExpr); the interpreter itself stays free of the recipe kit */
export function useExpr(fn) { EXPR = fn; }
const FUNCS = new Set(['min', 'max', 'sin', 'cos', 'tan', 'sqrt', 'abs', 'pow', 'floor', 'round', 'clamp', 'lerp', 'rad', 'rand', 'PI', 'TAU']);

// ------------------------------------------------------------------------------------------------ domains
/** A domain is where a list writes: { kind, n, axes, pos(i, out), normalY?(i), object?(i), role?(i), has(name), get(name) -> { data, width } | null, make(name, width, init) -> { data, width }, default(name) }.
 *  arrayDomain makes one over plain arrays: o = { n, kind, axes, pos (flat xyz, any array, or (i, out) => out), normalY, object (i) => id, role (i) => string, arrays: { name: Float32Array | { data, width } },
 *  defaults: { name: number | [r, g, b] }, ctor: Float32Array (Float64Array keeps doubles, for a grid that feeds a formula) } */
export function arrayDomain(o = {}) {
  const n = o.n ?? (o.pos && !(o.pos instanceof Function) ? (o.pos.length / 3) | 0 : 0), store = new Map(), ctor = o.ctor ?? Float32Array;
  for (const [k, v] of Object.entries(o.arrays ?? {})) store.set(k, v.data ? v : { data: v, width: (v.length / n) | 0 || 1 });
  const P = o.pos, defaults = o.defaults ?? {};
  const D = {
    kind: o.kind ?? 'instance', n, axes: o.axes ?? 'xyz', arrays: store,
    pos: P instanceof Function ? P : P ? (i, out) => { out[0] = P[i * 3]; out[1] = P[i * 3 + 1]; out[2] = P[i * 3 + 2]; } : (i, out) => { out[0] = 0; out[1] = 0; out[2] = 0; },
    normalY: o.normalY ?? null, object: o.object ?? null, role: o.role ?? null,
    has: (k) => store.has(k), get: (k) => store.get(k) ?? null,
    make(k, width, init) {
      const e = { data: new ctor(n * width), width }; const d = init ?? defaults[k] ?? 0;
      if (width === 1) { if (d) e.data.fill(d); } else { const v = isVec(d) ? d : [d, d, d]; for (let i = 0; i < n; i++) { e.data[i * 3] = v[0]; e.data[i * 3 + 1] = v[1]; e.data[i * 3 + 2] = v[2]; } }
      store.set(k, e); return e;
    },
    default: (k) => defaults[k] ?? 0,
    /** the array of a name after a run */
    data: (k) => store.get(k)?.data ?? null,
  };
  return D;
}

/** a ground grid (the density and growth cells): nx x nz cells of `cell` m, the first cell's corner at (x0, z0), index = j * nx + i, the position the cell centre (x0 + (i + 0.5) * cell, y, z0 + (j + 0.5) * cell).
 *  o.y is a height (a number or (x, z) => y); the arrays are Float64 so a formula built on them keeps its precision (o.ctor to change) */
export function gridDomain(o) {
  const nx = o.nx ?? o.n, nz = o.nz ?? o.n, cell = o.cell ?? 1, x0 = o.x0 ?? 0, z0 = o.z0 ?? 0, hy = o.y ?? 0;
  return arrayDomain({ ...o, n: nx * nz, kind: 'ground', axes: 'xz', ctor: o.ctor ?? Float64Array,
    pos: (idx, out) => { const i = idx % nx, j = (idx / nx) | 0, x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; out[0] = x; out[1] = hy instanceof Function ? hy(x, z) : hy; out[2] = z; } });
}

/** a mesh's vertex or face domain over mesh-attributes.js: scalar names and vec3 names (vertex3, face3) share it; o.object / o.role name the mesh (default mesh.name and mesh.userData.role) */
export function meshDomain(A, domain = 'vertex', o = {}) {
  const vertex = domain === 'vertex', n = vertex ? A.nv : A.nf, id = o.object ?? A.mesh?.name ?? A.mesh?.userData?.id ?? '', role = o.role ?? A.mesh?.userData?.role ?? null;
  let fc = null, fn = null;
  const faces = () => {
    if (fc) return; fc = new Float32Array(A.nf * 3); fn = new Float32Array(A.nf); const p = A.pos, ix = A.index, nr = A.nrm;
    for (let f = 0; f < A.nf; f++) { const a = ix[f * 3] * 3, b = ix[f * 3 + 1] * 3, c = ix[f * 3 + 2] * 3; fc[f * 3] = (p[a] + p[b] + p[c]) / 3; fc[f * 3 + 1] = (p[a + 1] + p[b + 1] + p[c + 1]) / 3; fc[f * 3 + 2] = (p[a + 2] + p[b + 2] + p[c + 2]) / 3; fn[f] = (nr[a + 1] + nr[b + 1] + nr[c + 1]) / 3; }
  };
  return {
    kind: domain, n, axes: 'xyz', mesh: A,
    pos: vertex ? (i, out) => { out[0] = A.pos[i * 3]; out[1] = A.pos[i * 3 + 1]; out[2] = A.pos[i * 3 + 2]; } : (i, out) => { faces(); out[0] = fc[i * 3]; out[1] = fc[i * 3 + 1]; out[2] = fc[i * 3 + 2]; },
    normalY: vertex ? (i) => A.nrm[i * 3 + 1] : (i) => { faces(); return fn[i]; },
    object: () => id, role: () => role,
    has: (k) => A.has(k, domain) || A.has(k, domain + '3'),
    get: (k) => (A.has(k, domain) ? { data: A[domain](k), width: 1 } : A.has(k, domain + '3') ? { data: A[domain + '3'](k), width: 3 } : null),
    make: (k, width, init) => (width === 3 ? { data: A[domain + '3'](k, isVec(init) ? init : init != null ? [init, init, init] : undefined), width: 3 } : { data: A[domain](k, isVec(init) ? init[0] : init), width: 1 }),
    default: (k) => (A.defaults3.get(k) ?? A.defaults.get(k) ?? 0),
  };
}

// ------------------------------------------------------------------------------------------------ geometry sources for masks and distance ramps
/** a spatial hash of points (flat xyz): dist(x, y, z, max) is the distance to the nearest point within max metres, else Infinity */
export function pointsGeometry(P, o = {}) {
  const n = (P.length / 3) | 0, cs = o.cell ?? 1, map = new Map(), key = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
  for (let v = 0; v < n; v++) { const h = key(Math.floor(P[v * 3] / cs), Math.floor(P[v * 3 + 1] / cs), Math.floor(P[v * 3 + 2] / cs)); let l = map.get(h); if (!l) map.set(h, (l = [])); l.push(v); }
  return { n, dist(x, y, z, max = 10) {
    const r = Math.ceil(max / cs), ci = Math.floor(x / cs), cj = Math.floor(y / cs), ck = Math.floor(z / cs); let best = max * max, hit = false;
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) for (let k = ck - r; k <= ck + r; k++) {
      const l = map.get(key(i, j, k)); if (!l) continue;
      for (const v of l) { const dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < best || (!hit && d2 <= best)) { best = d2; hit = true; } }
    }
    return hit ? Math.sqrt(best) : Infinity;
  } };
}
/** a mesh as a geometry for masks: its vertices, and (spacing m, default 0.5) points laid across every triangle whose edge is longer, so a long wall is near along its whole face and not only at its corners */
export function meshGeometry(A, o = {}) {
  const sp = o.spacing ?? 0.5, pts = Array.from(A.pos), ix = A.index, p = A.pos;
  for (let f = 0; f < A.nf; f++) {
    const a = ix[f * 3] * 3, b = ix[f * 3 + 1] * 3, c = ix[f * 3 + 2] * 3, e = Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2])), m = Math.ceil(e / sp);
    if (m < 2) continue;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { if ((i === 0 && j === 0) || (i === m && j === 0) || (i === 0 && j === m)) continue; const s = i / m, t = j / m; pts.push(p[a] + (p[b] - p[a]) * s + (p[c] - p[a]) * t, p[a + 1] + (p[b + 1] - p[a + 1]) * s + (p[c + 1] - p[a + 1]) * t, p[a + 2] + (p[b + 2] - p[a + 2]) * s + (p[c + 2] - p[a + 2]) * t); }
  }
  return pointsGeometry(pts, { cell: o.cell ?? Math.max(sp * 2, 0.5) });
}
/** polylines ([[x, y, z] | [x, z], ...] or { pts }) as a geometry; the distance is measured on the ground plane (x, z) */
export function polylineGeometry(lines, o = {}) {
  const bucket = o.bucket ?? 16, B = new Map(), key = (i, j) => (i * 73856093) ^ (j * 19349663); let n = 0;
  for (const L of lines) { const P = L.pts ?? L; for (let k = 0; k + 1 < P.length; k++) {
    const ax = P[k][0], az = P[k][P[k].length - 1], bx = P[k + 1][0], bz = P[k + 1][P[k + 1].length - 1], i0 = Math.floor(Math.min(ax, bx) / bucket), i1 = Math.floor(Math.max(ax, bx) / bucket), j0 = Math.floor(Math.min(az, bz) / bucket), j1 = Math.floor(Math.max(az, bz) / bucket);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const h = key(i, j); (B.get(h) ?? B.set(h, []).get(h)).push(ax, az, bx, bz); } n++; } }
  return { n, dist(x, y, z, max = 8) {
    let best = max * max, hit = false; const r = Math.ceil(max / bucket), ci = Math.floor(x / bucket), cj = Math.floor(z / bucket);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) { const s = B.get(key(i, j)); if (!s) continue;
      for (let q = 0; q < s.length; q += 4) { const dx = s[q + 2] - s[q], dz = s[q + 3] - s[q + 1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - s[q]) * dx + (z - s[q + 1]) * dz) / l2), ex = x - s[q] - dx * t, ez = z - s[q + 1] - dz * t, d2 = ex * ex + ez * ez; if (d2 < best || (!hit && d2 <= best)) { best = d2; hit = true; } } }
    return hit ? Math.sqrt(best) : Infinity;
  } };
}
const nearest = (g, x, y, z, max) => {
  if (Array.isArray(g)) { let m = Infinity; for (const q of g) m = Math.min(m, nearest(q, x, y, z, max)); return m; }
  return g.dist(x, y, z, max);
};

// ------------------------------------------------------------------------------------------------ blends, remaps, ramps (the stack's, in numbers)
const BLEND = {
  mix: (a, b) => b, add: (a, b) => a + b, subtract: (a, b) => a - b, multiply: (a, b) => a * b, screen: (a, b) => 1 - (1 - a) * (1 - b),
  overlay: (a, b) => (a < 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b)), min: (a, b) => Math.min(a, b), max: (a, b) => Math.max(a, b), difference: (a, b) => Math.abs(a - b),
};
const blend = (mode, a, b, w) => (mode === 'add' ? a + b * w : mode === 'subtract' ? a - b * w : w === 1 ? BLEND[mode](a, b) : a + (BLEND[mode](a, b) - a) * w);
const COMBINE = { multiply: (a, b) => a * b, max: Math.max, min: Math.min, add: (a, b) => clamp(a + b), subtract: (a, b) => clamp(a - b), smooth: (a, b) => a + b - a * b, screen: (a, b) => a + b - a * b };
const rampAt = (x, stops) => { let r = stops[0][1]; for (let i = 0; i + 1 < stops.length; i++) { const [a0, v0] = stops[i], [a1, v1] = stops[i + 1]; r += (v1 - v0) * clamp((x - a0) / Math.max(a1 - a0, 1e-5)); } return r; };
function remapFn(r) {
  if (r.levels) { const [lo = 0, hi = 1, ga = 1, o0 = 0, o1 = 1] = r.levels, span = Math.max(hi - lo, 1e-5); return (x) => o0 + (o1 - o0) * Math.pow(clamp((x - lo) / span), ga); }
  if (r.threshold != null) { const s = Math.max(r.soft ?? 0.05, 1e-4), a = r.threshold - s; return (x) => { const u = clamp((x - a) / (s * 2)); return u * u * (3 - 2 * u); }; }
  if (r.invert) return (x) => 1 - x;
  if (r.mul != null || r.add != null) { const m = r.mul ?? 1, a = r.add ?? 0; return (x) => x * m + a; }
  if (r.ramp) return (x) => rampAt(x, r.ramp);
  if (r.smoothstep) { const [a, b] = r.smoothstep; return (x) => sm(a, b, x); }
  if (r.clamp) { const [a, b] = r.clamp; return (x) => clamp(x, a, b); }
  throw new Error('attrlayers: unknown remap ' + JSON.stringify(r));
}
const remapAll = (list) => { const fs = [].concat(list ?? []).map(remapFn); return fs.length ? (x) => { for (let q = 0; q < fs.length; q++) x = fs[q](x); return x; } : null; };

function hsvMove(c, dh, ds, dv) {
  const r = c[0], g = c[1], b = c[2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d > 1e-9) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (((h / 6 + dh) % 1) + 1) % 1; const s = clamp((mx > 0 ? d / mx : 0) + ds), v = Math.max(0, mx * (1 + dv)), k = h * 6, i = Math.floor(k) % 6, f = k - Math.floor(k), p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i];
}

// ------------------------------------------------------------------------------------------------ the interpreter
/** run a spec over domains; returns { lists: [{ attr, domain, n, width, written, unknown, ms }], ms } */
export function runLayers(spec, domains, ctx = {}) {
  const lists = spec.lists ?? [spec], t0 = now(), out = [], single = domains && domains.n !== undefined && domains.get;
  for (const L of lists) {
    const D = single ? domains : domains[L.domain ?? 'vertex'];
    if (!D) throw new Error('attrlayers: the list for ' + L.attr + ' names the domain ' + (L.domain ?? 'vertex') + ', which was not given');
    out.push(runList(L, D, ctx));
  }
  return { format: FORMAT, lists: out, ms: +(now() - t0).toFixed(2) };
}

function runList(list, D, ctx) {
  const t0 = now(), attr = list.attr; if (!attr) throw new Error('attrlayers: a list needs an attr');
  const unknown = new Set(), existing = D.get(attr), layers = list.layers ?? [];
  const vec = (v) => isVec(v) || isHex(v), colourish = layers.some((L) => vec(L.value) || vec(L.min) || vec(L.max) || L.hue != null || L.sat != null || L.val != null || (L.stops && vec(L.stops[0][1])));
  const w = existing ? existing.width : list.width ?? WIDTH[attr] ?? (colourish || vec(list.default) ? 3 : 1);
  if (existing && list.width && list.width !== w) throw new Error('attrlayers: ' + attr + ' is a ' + w + '-wide attribute here, the list says ' + list.width);
  const store = existing ?? D.make(attr, w, list.default ?? D.default(attr)), data = store.data;
  const need = { pos: false }, P = [0, 0, 0], E = { i: 0, x: 0, y: 0, z: 0, v: new Float64Array(3), lv: new Float64Array(layers.length + 1), geo: new Map() };
  const axesDefault = D.axes ?? 'xyz', seed0 = ctx.seed ?? 0;

  // ---- references: a number from the element
  const attrRef = (name) => {
    if (name === attr) return (E) => E.v[0];
    const a = D.get(name); if (!a) { unknown.add(name); const d = D.default(name); return () => (isVec(d) ? d[0] : d); }
    const { data: ad, width: aw } = a; return aw === 1 ? (E) => ad[E.i] : (E) => (ad[E.i * 3] + ad[E.i * 3 + 1] + ad[E.i * 3 + 2]) / 3;
  };
  const geoDist = (sel, max) => {
    const g = ctx.geometries?.[sel] ?? ctx.geometry?.(sel); if (!g) throw new Error('attrlayers: no geometry ' + sel + ' (pass ctx.geometries[' + JSON.stringify(sel) + '])');
    need.pos = true; const k = sel + '|' + max;
    return (E) => { let d = E.geo.get(k); if (d === undefined) { d = nearest(g, E.x, E.y, E.z, max); E.geo.set(k, d); } return d; };
  };
  const exprRef = (src) => {
    const comp = ctx.compileExpr ?? EXPR; if (!comp) throw new Error('attrlayers: an expression needs the compiler: import attrs/expr.js once, or pass ctx.compileExpr');
    const f = comp(src), names = [...new Set(String(src).match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [])].filter((s) => !FUNCS.has(s)), sc = {}, getters = names.map((nm) => {
      if (nm === 'x' || nm === 'y' || nm === 'z' || nm === 'height') need.pos = true;
      if (nm === 'x') return (E) => E.x; if (nm === 'y' || nm === 'height') return (E) => E.y; if (nm === 'z') return (E) => E.z; if (nm === 'i' || nm === 'index') return (E) => E.i; if (nm === 'up') return (E) => (D.normalY ? D.normalY(E.i) : 1);
      return attrRef(nm);
    });
    return (E) => { for (let q = 0; q < names.length; q++) sc[names[q]] = getters[q](E); return f(sc); };
  };
  const ref = (r) => {
    if (typeof r === 'number') return () => r;
    if (isRef(r)) {
      const nm = r.slice(1);
      if (nm === 'height' || nm === 'y') { need.pos = true; return (E) => E.y; } if (nm === 'x') { need.pos = true; return (E) => E.x; } if (nm === 'z') { need.pos = true; return (E) => E.z; }
      if (nm === 'up') return (E) => (D.normalY ? D.normalY(E.i) : 1); if (nm === 'index') return (E) => E.i; if (nm === 'self') return (E) => E.v[0];
      return attrRef(nm.startsWith('attr.') ? nm.slice(5) : nm);
    }
    if (r && typeof r === 'object') {
      if (r.distance) { const d = geoDist(r.distance.to, r.distance.max ?? 10); return (E) => { const v = d(E); return v === Infinity ? (r.distance.max ?? 10) : v; }; }
      if (r.expr != null) return exprRef(r.expr);
      if (r.layer != null) { const k = layerIndex(r.layer); return (E) => E.lv[k]; }
    }
    if (typeof r === 'string') { const k = layerIndex(r, true); if (k >= 0) return (E) => E.lv[k]; }
    throw new Error('attrlayers: cannot read ' + JSON.stringify(r));
  };
  const names = new Map(); layers.forEach((L, k) => { if (L.name) names.set(L.name, k); });
  const layerIndex = (nm, soft) => { const k = names.get(nm); if (k === undefined) { if (soft) return -1; throw new Error('attrlayers: ' + nm + ' is not a layer name (' + [...names.keys()].join(', ') + ')'); } return k; };

  // ---- a mask: element -> 0..1
  const maskFn = (m) => {
    if (typeof m === 'string') { const f = ref(m); return (E) => clamp(f(E)); }
    const by = m.by ?? (m.attr != null ? '@' + m.attr : m.ref != null ? m.ref : m.expr != null ? { expr: m.expr } : m.geometry != null ? { geometry: m.geometry } : m.object != null ? { object: m.object } : m.role != null ? { role: m.role } : m.layer != null ? { layer: m.layer } : null);
    if (by == null) throw new Error('attrlayers: a mask needs what it is by: ' + JSON.stringify(m));
    const inv = !!m.invert;
    let raw;
    if (by && typeof by === 'object' && by.geometry != null) {
      const within = by.within ?? m.within ?? 1, feather = by.feather ?? m.feather ?? 0, d = geoDist(by.geometry, within + 1e-9);
      raw = (E) => 1 - sm(within - feather, within, d(E)); if (feather <= 0) raw = (E) => (d(E) <= within ? 1 : 0);
      return (E) => { const v = raw(E); return inv ? 1 - v : v; };
    }
    if (by && typeof by === 'object' && (by.object != null || by.role != null)) {
      const want = [].concat(by.object ?? by.role).map(String), get = by.object != null ? (i) => D.object?.(i) : (i) => D.role?.(i);
      return (E) => { const v = want.includes(String(get(E.i))) ? 1 : 0; return inv ? 1 - v : v; };
    }
    const f = ref(by);
    const feather = m.feather ?? m.soft;
    let shape;
    if (m.threshold != null) { const t = m.threshold, s = Math.max(feather ?? 0.05, 1e-4); shape = (x) => sm(t - s, t + s, x); }
    else if (m.levels) { const g = remapFn({ levels: m.levels }); shape = (x) => clamp(g(x)); }
    else shape = (x) => clamp(x);
    return (E) => { const v = shape(f(E)); return inv ? 1 - v : v; };
  };
  const maskChain = (list) => {
    const ms = [].concat(list ?? []).map((m) => ({ f: maskFn(m), c: COMBINE[m.combine ?? 'multiply'] ?? (() => { throw new Error('attrlayers: no combine ' + m.combine); })() }));
    return ms.length ? (E, acc) => { for (let q = 0; q < ms.length; q++) acc = ms[q].c(acc, ms[q].f(E)); return acc; } : null;
  };

  // ---- the layers
  const comps = layers.map((L, k) => compileLayer(L, k));
  function compileLayer(L, k) {
    const op = L.op ?? 'set', mode = L.blend ?? 'mix'; if (!BLEND[mode]) throw new Error('attrlayers: no blend mode ' + mode + ' (' + Object.keys(BLEND).join(', ') + ')');
    const rm = remapAll(L.remap), masks = maskChain(L.mask), amount = L.amount == null ? () => 1 : typeof L.amount === 'number' ? () => L.amount : ref(L.amount);
    const col = (v) => (isHex(v) ? hexTo(v, L.space !== 'linear') : isVec(v) ? v : [v, v, v]);
    // a value source writes its result into `into` (3 numbers)
    let src, applyDirect = null;
    if (op === 'mask') {
      const f = maskFn(L), c = COMBINE[L.combine ?? 'multiply'], prev = L.with != null ? layerIndex(L.with) : (() => { for (let q = k - 1; q >= 0; q--) if ((layers[q].op ?? 'set') === 'mask') return q; return -1; })();
      return (E) => { let m = f(E); if (L.combine && prev >= 0) m = c(E.lv[prev], m); E.lv[k] = m; };
    }
    if (op === 'set') {
      if (L.from != null) { const f = ref(L.from); src = (E, into) => { const x = f(E); into[0] = x; into[1] = x; into[2] = x; }; }
      else { const v = L.value; if (v == null) throw new Error('attrlayers: set needs a value or a from'); const c = w === 3 ? col(v) : [isVec(v) ? v[0] : v, 0, 0]; src = (E, into) => { into[0] = c[0]; into[1] = c[1]; into[2] = c[2]; }; }
    } else if (op === 'expr') {
      const f = exprRef(L.expr); src = (E, into) => { const x = f(E); into[0] = x; into[1] = x; into[2] = x; };
    } else if (op === 'ramp') {
      const f = ref(L.from ?? '@height'), stops = L.stops ?? L.ramp; if (!stops?.length) throw new Error('attrlayers: a ramp needs stops');
      if (w === 3) { const cs = stops.map(([at, c]) => [at, col(c)]), per = [0, 1, 2].map((c) => cs.map(([at, v]) => [at, v[c]])); src = (E, into) => { const x = f(E); for (let c = 0; c < 3; c++) into[c] = rampAt(x, per[c]); }; }
      else { const ss = stops.map(([at, c]) => [at, c]); src = (E, into) => { const x = rampAt(f(E), ss); into[0] = x; into[1] = x; into[2] = x; }; }
    } else if (op === 'noise') {
      need.pos = true; const N = L.noise ?? {}, type = N.type ?? 'fbm', axes = N.axes ?? axesDefault, flav = N.flavour ?? 'attr', seed = (N.seed ?? 0) + seed0 | 0, h = HASHES[flav]?.(seed);
      if (!h) throw new Error('attrlayers: no noise flavour ' + flav);
      const sc = N.size != null ? null : (Array.isArray(N.scale) ? N.scale : [N.scale ?? 1, N.scale ?? 1, N.scale ?? 1]), sz = N.size != null ? (Array.isArray(N.size) ? N.size : [N.size, N.size, N.size]) : null, off = N.offset ?? [0, 0, 0], out = L.out ?? [0, 1];
      const f2 = (x, y, z) => noise2(x, z, h, 0), f3 = (x, y, z) => noise3(x, y, z, h), fn = axes === 'xyz' ? f3 : f2, single = type === 'value' || type === 'perlin' || (N.octaves ?? 4) === 1, fo = { type, octaves: N.octaves, lacunarity: N.lacunarity, gain: N.gain };
      const o0 = off[0] ?? 0, o1 = off.length > 2 ? off[1] : 0, o2 = off[off.length - 1] ?? 0;
      src = (E, into) => {
        const qx = (sz ? E.x / sz[0] : E.x * sc[0]) + o0, qy = (sz ? E.y / sz[1] : E.y * sc[1]) + o1, qz = (sz ? E.z / sz[2] : E.z * sc[2]) + o2, n = single ? fn(qx, qy, qz) : fractal(fn, qx, qy, qz, fo), x = out[0] + (out[1] - out[0]) * n;
        into[0] = x; into[1] = x; into[2] = x;
      };
    } else if (op === 'randomize') {
      const seed = (L.seed ?? 0) + seed0 | 0, h = HASHES.attr(seed), per = L.per ?? 'element', by = per === 'group' ? ref(L.by ?? '@self') : null, gauss = L.dist === 'gauss', colourMove = L.hue != null || L.sat != null || L.val != null;
      const keyOf = per === 'object' ? (E) => strHash(String(D.object?.(E.i) ?? '')) : per === 'group' ? (E) => Math.round(by(E) * 1000) : (E) => E.i;
      const mn = L.min ?? 0, mx = L.max ?? 1, lo = isVec(mn) || isHex(mn) ? col(mn) : [mn, mn, mn], hi = isVec(mx) || isHex(mx) ? col(mx) : [mx, mx, mx];
      const draw = (key, ch) => { if (!gauss) return h(key, ch, 0); const u1 = Math.max(h(key, ch, 1), 1e-9), u2 = h(key, ch, 2); return clamp(0.5 + Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) / 6); };
      if (colourMove) {
        const dh = L.hue ?? 0, ds = L.sat ?? 0, dv = L.val ?? 0;
        src = (E, into) => { const key = keyOf(E), c = hsvMove([E.v[0], E.v[1], E.v[2]], (draw(key, 0) * 2 - 1) * dh, (draw(key, 1) * 2 - 1) * ds, (draw(key, 2) * 2 - 1) * dv); into[0] = c[0]; into[1] = c[1]; into[2] = c[2]; };
      } else if (w === 3 && (isVec(mn) || isVec(mx) || isHex(mn) || isHex(mx))) src = (E, into) => { const key = keyOf(E); for (let c = 0; c < 3; c++) into[c] = lo[c] + (hi[c] - lo[c]) * draw(key, c); };
      else src = (E, into) => { const x = lo[0] + (hi[0] - lo[0]) * draw(keyOf(E), 0); into[0] = x; into[1] = x; into[2] = x; };
    } else throw new Error('attrlayers: no op ' + op + ' (set, randomize, noise, ramp, mask, expr)');
    const val = new Float64Array(3), chans = w;
    return (E) => {
      let wt = amount(E); if (masks) wt = masks(E, wt); E.lv[k] = 0;
      src(E, val); if (rm) for (let c = 0; c < chans; c++) val[c] = rm(val[c]);
      E.lv[k] = val[0];
      if (wt === 0 && mode !== 'mix') return;
      for (let c = 0; c < chans; c++) E.v[c] = blend(mode, E.v[c], val[c], wt);
    };
  }

  // ---- the list: which elements, and what closes it
  const on = list.on ? maskFn(list.on) : null;
  const close = remapAll(list.remap), cl = list.clamp;
  // positions are needed when anything above asked for them (or the mask did)
  let written = 0; const v = E.v, n = D.n;
  for (let i = 0; i < n; i++) {
    E.i = i; if (need.pos) { D.pos(i, P); E.x = P[0]; E.y = P[1]; E.z = P[2]; } if (E.geo.size) E.geo.clear();
    if (on && on(E) <= 0.5) continue;
    if (w === 1) v[0] = data[i]; else { v[0] = data[i * 3]; v[1] = data[i * 3 + 1]; v[2] = data[i * 3 + 2]; }
    for (let q = 0; q < comps.length; q++) comps[q](E);
    if (close) for (let c = 0; c < w; c++) v[c] = close(v[c]);
    if (cl) for (let c = 0; c < w; c++) v[c] = clamp(v[c], cl[0], cl[1]);
    if (w === 1) data[i] = v[0]; else { data[i * 3] = v[0]; data[i * 3 + 1] = v[1]; data[i * 3 + 2] = v[2]; }
    written++;
  }
  return { attr, domain: D.kind, n, width: w, written, unknown: [...unknown], ms: +(now() - t0).toFixed(2) };
}
