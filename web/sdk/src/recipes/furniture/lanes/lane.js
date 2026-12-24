// lane.js: const lane = createLane(line, { heightAt, kind, knobs, tier, groundColour, join, grids }); scene.add(lane.group); terrain heights from lane.terrainHeightAt (the ground with the lane cut in, tucked under the ribbon) lane.heightAt(x, z) the surface you stand on: road, verges and banks cut into the land lane.set(knobs) colours and wear update live; width, ruts and banks rebuild the ribbon (a few ms per km) lane.dispose() Also the pieces wall.js, fence.js and verge.js share: Path (a smoothed line with fast nearest-point queries), a hash and value noise that give the same numbers in JS and in WGSL, the knob helpers and surfaceMaterial(). Everything is procedural; no textures or models are loaded. Methods only: Catmull-Rom (centripetal, Barry-Goldman form), PCG hash (O'Neill, Apache-2.0), bump from screen-space derivatives (Mikkelsen 2010, method only).
import * as THREE from 'three/webgpu';
import { laneKnobs, LANE_KINDS, kindDefaults } from './knobs.js';
export { laneKnobs, LANE_KINDS, kindDefaults };
import { resolveAttr } from '../../../attrs/registry.js';
import { Fn, wgsl, wgslFn, uniform, float, vec2, vec3, vec4, attribute, positionWorld, positionView, normalViewGeometry, mix, smoothstep,
  abs, max, min, exp, length, dot, normalize, cross, property, faceDirection, select, sign, fract, floor, cos, sin, cameraViewMatrix } from 'three/tsl';

// the geometric normal in view space: normalView itself would loop back through the material's own normalNode
const NV = normalViewGeometry.mul(faceDirection);

// ---------------------------------------------------------------- hash and noise, identical on CPU and GPU
const pcg = v => {
  const s = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
};
export const hc = (x, y, salt) => pcg((Math.imul(x | 0, 668265261) ^ ((Math.imul(y | 0, 374761393) + Math.imul(salt >>> 0, 2654435769)) >>> 0)) >>> 0);
export const rnd = (x, y, salt) => (hc(x, y, salt) >>> 8) / 16777216;
const fade = f => f * f * f * (f * (f * 6 - 15) + 10);
export function noise(x, y, salt) {
  const ix = Math.floor(x), iy = Math.floor(y), ux = fade(x - ix), uy = fade(y - iy);
  const a = rnd(ix, iy, salt), b = rnd(ix + 1, iy, salt), c = rnd(ix, iy + 1, salt), d = rnd(ix + 1, iy + 1, salt);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}
export function fbm(x, y, salt) {
  let s = 0, a = 0.5;
  for (let i = 0; i < 3; i++) { s += a * noise(x, y, salt + i * 17); const nx = 1.6 * x - 1.2 * y + 3.1; y = 1.2 * x + 1.6 * y + 1.7; x = nx; a *= 0.5; }
  return s / 0.875;
}
export const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export const LIB = wgsl(/* wgsl */`
fn lw_pcg(v: u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn lw_hc(c: vec2i, salt: u32) -> u32 { return lw_pcg((bitcast<u32>(c.x) * 668265261u) ^ ((bitcast<u32>(c.y) * 374761393u) + (salt * 2654435769u))); }
fn lw_u(h: u32) -> f32 { return f32(h >> 8u) * (1.0 / 16777216.0); }
fn lw_noise(p: vec2f, salt: u32) -> f32 {
  let i = vec2i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = lw_u(lw_hc(i, salt)); let b = lw_u(lw_hc(i + vec2i(1, 0), salt));
  let c = lw_u(lw_hc(i + vec2i(0, 1), salt)); let d = lw_u(lw_hc(i + vec2i(1, 1), salt));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`);
// value noise 0..1
export const tNoise = wgslFn(`fn lw_n(p: vec2f, salt: f32) -> f32 { return lw_noise(p, u32(salt + 0.5)); }`, [LIB]);
// three octaves, mean about 0.5
export const tFbm = wgslFn(`fn lw_fbm(p: vec2f, salt: f32) -> f32 {
  var s = 0.0; var a = 0.5; var q = p;
  for (var i = 0u; i < 3u; i++) { s += a * lw_noise(q, u32(salt + 0.5) + i * 17u); q = mat2x2f(1.6, 1.2, -1.2, 1.6) * q + vec2f(3.1, 1.7); a *= 0.5; }
  return s / 0.875;
}`, [LIB]);
// one uniform random for an integer cell (the same number rnd(x, y, salt) gives in JS)
export const tRnd = wgslFn(`fn lw_rnd(c: vec2f, salt: f32) -> f32 { return lw_u(lw_hc(vec2i(floor(c)), u32(salt + 0.5))); }`, [LIB]);
// the same for an integer cell that arrives as a float attribute (a stone's course and place): rounded, not floored
export const tRndI = wgslFn(`fn lw_rndi(c: vec2f, salt: f32) -> f32 { return lw_u(lw_hc(vec2i(floor(c + vec2f(0.5))), u32(salt + 0.5))); }`, [LIB]);
// a whole number carried by an attribute, tested for: eq(type, 1) is true for 0.9999999 and 1.0000002 as well
export const eq = (a, b) => a.sub(b).abs().lessThan(0.5);
// cellular noise: x = distance to the nearest point, y = second nearest, z = id of the nearest (0..1), w = y - x (edge)
export const tCell = wgslFn(`fn lw_cell(p: vec2f, salt: f32, jit: f32) -> vec4f {
  let i = vec2i(floor(p)); var f1 = 9.0; var f2 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let c = i + vec2i(x, y); let h = lw_hc(c, u32(salt + 0.5));
    let o = vec2f(c) + 0.5 + (vec2f(lw_u(h), lw_u(lw_pcg(h))) - 0.5) * jit; let d = length(p - o);
    if (d < f1) { f2 = f1; f1 = d; id = lw_u(lw_pcg(h ^ 1540483477u)); } else if (d < f2) { f2 = d; }
  } }
  return vec4f(f1, f2, id, f2 - f1);
}`, [LIB]);

// ---------------------------------------------------------------- knobs
// Every knob is { type, default, min, max, step?, desc }; colours are { type: 'color', default: '#rrggbb', desc }.
export function knobValues(defs, ...overrides) {
  const k = {};
  for (const [key, d] of Object.entries(defs)) k[key] = d.default;
  for (const o of overrides) if (o) for (const key in o) if (key in defs) k[key] = o[key];
  return k;
}
// uniforms for every knob (colours become linear THREE.Color uniforms)
export function knobUniforms(defs, values) {
  const U = {};
  for (const [key, d] of Object.entries(defs)) { if (d.type === 'string' || d.type === 'enum') continue; U[key] = d.type === 'color' ? uniform(new THREE.Color(values[key])) : uniform(+values[key]); }
  return U;
}
export function setUniforms(U, defs, values) {
  for (const key in values) if (U[key] && defs[key]) { if (defs[key].type === 'color') U[key].value.set(values[key]); else U[key].value = +values[key]; }
}

// ---------------------------------------------------------------- materials
// The surface is computed in setupDiffuseColor, not colorNode: three r186's shadow pass multiplies by colorNode.a, so a
// heavy colorNode would run once per shadow-map texel. build() returns { albedo, rough, h?, ao?, emissive?, normal? };
// h is a height in metres turned into a bumped normal from screen-space derivatives.
let matId = 0;
export function bumpView(h, N = NV) {
  const dh = vec2(h.dFdx(), h.dFdy());
  const sx = positionView.dFdx(), sy = positionView.dFdy();
  const R1 = cross(sy, N), R2 = cross(N, sx);
  const det = dot(sx, R1).mul(faceDirection);
  const grad = sign(det).mul(dh.x.mul(R1).add(dh.y.mul(R2)));
  return normalize(abs(det).mul(N).sub(grad));
}
// cutout: build() may return `alpha`; pixels under 0.5 are discarded (use for see-through walls; such meshes should not cast shadows)
// host: true reads the `host` vec4 attribute (see HOST below) and applies its tint, wetness, snow and moss over build()'s result
export function surfaceMaterial(build, { side = THREE.FrontSide, alpha = null, alphaTest = 0, cutout = false, name = 'lw', host = false } = {}) {
  const id = matId++;
  const alP = property('vec3', name + 'A' + id), nP = property('vec3', name + 'N' + id), rP = property('float', name + 'R' + id);
  const aoP = property('float', name + 'O' + id), eP = property('vec3', name + 'E' + id), aP = property('float', name + 'T' + id);
  const call = Fn(() => {
    const r = build();
    const n = (r.normal ?? (r.h ? bumpView(r.h) : NV)).toVar();
    let albedo = r.albedo, rough = r.rough;
    if (host) ({ albedo, rough } = applyHost(attribute('host', 'vec4'), attribute('host2', 'vec4'), albedo, rough, n));
    rP.assign(rough); aoP.assign(r.ao ?? float(1)); eP.assign(r.emissive ?? vec3(0));
    if (cutout) aP.assign(r.alpha ?? float(1));
    nP.assign(n);
    return albedo;
  })();
  const K = class extends THREE.MeshStandardNodeMaterial { setupDiffuseColor(builder) { alP.assign(call); return super.setupDiffuseColor(builder); } };
  const m = new K({ side });
  m.colorNode = cutout ? vec4(alP, aP) : alpha ? vec4(alP, alpha) : alP;
  if (alphaTest || cutout) m.alphaTest = alphaTest || 0.5;
  m.roughnessNode = rP; m.metalnessNode = float(0); m.normalNode = nP; m.aoNode = aoP; m.emissiveNode = eP;
  return m;
}
// ---------------------------------------------------------------- the host slot Two vec4 per vertex (lane ribbon, wall body, hedge mass) or per instance (wall stones, fence pieces, leaf cards, tufts) that the host sets and reads. All defaults are neutral, so a module looks the same until the host writes to it. Names are sdk/src/attrs/registry.js ATTRS (an alias resolves: 'damp' is wetness). host x tint (Cd as a multiplier: linear RGB packed as the integer 0xRRGGBB, 16777215 white = none) y wetness (0..1) z snow (0..1) w moss (0..1) host2 x lichen (0..1) y wear (0..1: the surface rubbed, dulled, pale) z damage (0..1: cracks and soot here; a wall's slumps and collapses by arc length) w age (0..1: greyer, mossier) tint is packed as r5 g5 b5 in one float (32767 = white): a vertex attribute is interpolated across a triangle, and a number near 16.7 million (8 bits a channel) came out a few units off on some GPUs, which drew red and black specks over every wall, lane and tuft; below 32768 a float keeps its whole part through any interpolation, and the shader rounds it
export const HOST_DEFAULT = [32767, 0, 0, 0], HOST2_DEFAULT = [0, 0, 0, 0];
const HOST_SLOT = { tint: [0, 0], wetness: [0, 1], snow: [0, 2], moss: [0, 3], lichen: [1, 0], wear: [1, 1], damage: [1, 2], age: [1, 3] };
export const HOST_ATTRS = Object.keys(HOST_SLOT);
const pack5 = c => { const k = new THREE.Color(c); const q = v => Math.max(0, Math.min(31, Math.round(Math.max(0, Math.min(1, v)) * 31))); return (q(k.r) << 10) | (q(k.g) << 5) | q(k.b); };
// the canonical host name of any name or alias (null when the slot has none)
export const hostName = n => { const c = resolveAttr(n) ?? n; return HOST_SLOT[c] ? c : null; };
// write { tint, wetness, snow, moss, lichen, wear, damage, age } (any subset, any alias) into element i of a host attribute (its .pair is host2)
export function writeHost(attr, i, v) {
  for (const key in v) {
    const c = hostName(key); if (!c) continue;
    const [which, k] = HOST_SLOT[c], arr = (which ? attr.pair : attr).array;
    arr[i * 4 + k] = c === 'tint' ? pack5(v[key]) : v[key];
  }
}
export function readHost(attr, i) {
  const a = attr.array, b = attr.pair.array, k = i * 4;
  const t = Math.round(a[k]);
  return { tint: '#' + new THREE.Color((t >> 10) / 31, ((t >> 5) & 31) / 31, (t & 31) / 31).getHexString(), wetness: a[k + 1], snow: a[k + 2], moss: a[k + 3], lichen: b[k], wear: b[k + 1], damage: b[k + 2], age: b[k + 3] };
}
// host and host2 filled with the defaults: per instance for an InstancedBufferGeometry, per vertex otherwise; returns host (host2 is host.pair)
export function addHost(geo) {
  const inst = geo.isInstancedBufferGeometry, n = inst ? geo.instanceCount : geo.attributes.position.count;
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set(HOST_DEFAULT, i * 4);
  const mk = arr => inst ? new THREE.InstancedBufferAttribute(arr, 4) : new THREE.BufferAttribute(arr, 4);
  geo.setAttribute('host', mk(a)); geo.setAttribute('host2', mk(b));
  geo.attributes.host.pair = geo.attributes.host2;
  return geo.attributes.host;
}
// host ranges, applied in order: [{ test(where-key) -> bool, v }]; keyOf(i) gives what the test reads (arc length s, or [x, z])
export function paintHost(attr, keyOf, ranges) {
  if (!ranges.length) return;
  for (let i = 0; i < attr.count; i++) { const key = keyOf(i); for (const r of ranges) if (r.test(key)) writeHost(attr, i, r.v); }
  attr.needsUpdate = true; attr.pair.needsUpdate = true;
}
// fold the ranges at one key into a full value (canonical names)
export function hostAt(ranges, key) {
  const out = { tint: '#ffffff', wetness: 0, snow: 0, moss: 0, lichen: 0, wear: 0, damage: 0, age: 0 };
  for (const r of ranges) if (r.test(key)) for (const k in r.v) { const c = hostName(k); if (c) out[c] = r.v[k]; }
  return out;
}
// the largest value one attribute takes at a key over the ranges (a wall reads damage and age by arc length to bend its profile)
export const hostMax = (ranges, name, key) => { let m = 0; for (const r of ranges) if (r.test(key)) for (const k in r.v) if (hostName(k) === name) m = Math.max(m, +r.v[k] || 0); return m; };
// the setter every module shares: setAttributes('wear', 0.6, { s0, s1 }) or setAttributes({ wear: 0.6, moss: 0.3 }, where); setHost(v, where) is the same call
export const asValues = (name, value) => (typeof name === 'object' ? name : { [name]: value });
// along a line: { s0, s1 } in metres of arc length, both optional
export const sRange = ({ s0 = -Infinity, s1 = Infinity } = {}) => s => s >= s0 && s < s1;
function applyHost(hs, hs2, albedo, rough, nView) {
  const t = floor(hs.x.add(0.5)), r5 = floor(t.div(1024)), g5 = floor(t.sub(r5.mul(1024)).div(32)), b5 = t.sub(r5.mul(1024)).sub(g5.mul(32));
  let c = albedo.mul(vec3(r5, g5, b5).div(31));
  const up = dot(nView, normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz)).toVar();
  const mn = tNoise({ p: positionWorld.xz.add(positionWorld.y).mul(2.4), salt: 901 });
  // age greys and darkens and brings moss; wear dulls and pales the surface; damage cracks and soots; lichen crusts
  const moss = hs.w.add(hs2.w.mul(0.45)).min(1);
  c = mix(c, vec3(0.2, 0.27, 0.1).mul(mn.mul(0.5).add(0.75)), moss.mul(smoothstep(0.35, 0.65, mn.add(moss.mul(0.5)).sub(0.25))).mul(smoothstep(-0.2, 0.5, up)));
  const lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, vec3(lum), hs2.w.mul(0.35).add(hs2.y.mul(0.3))).mul(float(1).sub(hs2.w.mul(0.12)));
  c = c.mul(float(1).add(hs2.y.mul(0.08)));
  const lc = tCell({ p: positionWorld.xz.add(positionWorld.y.mul(0.8)).mul(7), salt: 903, jit: 1 });
  const lich = smoothstep(0.2, 0.11, lc.x).mul(select(lc.z.lessThan(hs2.x.mul(0.6)), float(1), float(0))).mul(smoothstep(0.9, 0.5, hs.y));
  c = mix(c, mix(vec3(0.62, 0.66, 0.5), vec3(0.78, 0.68, 0.3), select(lc.z.lessThan(hs2.x.mul(0.12)), float(1), float(0))).mul(lum.mul(0.5).add(0.7)), lich.mul(0.75));
  const crack = smoothstep(0.02, 0.0, abs(tNoise({ p: positionWorld.xz.add(positionWorld.y.mul(1.3)).mul(5.5), salt: 904 }).sub(0.5))).mul(hs2.z);
  c = c.mul(float(1).sub(crack.mul(0.55))).mul(float(1).sub(hs2.z.mul(0.18)));
  c = mix(c, vec3(0.9, 0.92, 0.96), hs.z.mul(smoothstep(0.2, 0.7, up)));
  return { albedo: c.mul(float(1).sub(hs.y.mul(0.35))), rough: rough.mul(float(1).sub(hs.y.mul(0.55))).add(float(1).sub(rough).mul(hs2.y).mul(0.4)) };
}

// sky seen in a glossy surface: there is no environment map, so wet and polished surfaces add the sky colour by Fresnel
export function skySheen(sky, n, gloss) {
  const ndv = max(dot(n, normalize(positionView.negate())), 0);
  const f = float(1).sub(ndv); const f2 = f.mul(f);
  return sky.mul(f2.mul(f2).mul(f).mul(0.96).add(0.04)).mul(gloss);
}

// ---------------------------------------------------------------- Path
// A line through control points ([x, z] pairs or {x, z}), smoothed with centripetal Catmull-Rom and resampled every
// `spacing` metres. nearest(x, z) returns { s, d } (arc length and signed distance, + on the left) from a grid.
export class Path {
  constructor(line, { spacing = 0.5, reach = 40 } = {}) {
    const P = line.map(p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z ?? p.y]);
    const n = P.length, dense = [];
    const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i < n - 1; i++) {
      const p1 = P[i], p2 = P[i + 1];
      const p0 = i > 0 ? P[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
      const p3 = i < n - 2 ? P[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
      const t01 = Math.sqrt(dist(p0, p1)) || 1e-4, t12 = Math.sqrt(dist(p1, p2)) || 1e-4, t23 = Math.sqrt(dist(p2, p3)) || 1e-4;
      const m1 = [0, 1].map(c => (p2[c] - p1[c]) + t12 * ((p1[c] - p0[c]) / t01 - (p2[c] - p0[c]) / (t01 + t12)));
      const m2 = [0, 1].map(c => (p2[c] - p1[c]) + t12 * ((p3[c] - p2[c]) / t23 - (p3[c] - p1[c]) / (t12 + t23)));
      const steps = Math.max(2, Math.ceil(dist(p1, p2) / (spacing * 0.5)));
      for (let k = 0; k < steps; k++) {
        const t = k / steps, t2 = t * t, t3 = t2 * t;
        dense.push([0, 1].map(c => (2 * p1[c] - 2 * p2[c] + m1[c] + m2[c]) * t3 + (-3 * p1[c] + 3 * p2[c] - 2 * m1[c] - m2[c]) * t2 + m1[c] * t + p1[c]));
      }
    }
    dense.push(P[n - 1]);
    const cum = [0];
    for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + dist(dense[i - 1], dense[i]));
    const L = cum[cum.length - 1], count = Math.max(2, Math.round(L / spacing) + 1), ds = L / (count - 1);
    this.length = L; this.count = count; this.ds = ds; this.reach = reach;
    this.x = new Float64Array(count); this.z = new Float64Array(count); this.tx = new Float64Array(count); this.tz = new Float64Array(count);
    for (let i = 0, j = 0; i < count; i++) {
      const s = i * ds;
      while (j < dense.length - 2 && cum[j + 1] < s) j++;
      const f = Math.min(1, Math.max(0, (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1)));
      this.x[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f; this.z[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f;
    }
    for (let i = 0; i < count; i++) {
      const a = Math.max(0, i - 1), b = Math.min(count - 1, i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l; this.tz[i] = dz / l;
    }
    this._grid();
  }
  // point, tangent and left normal at arc length s
  at(s) {
    const f = Math.min(this.count - 1.000001, Math.max(0, s / this.ds)), i = Math.floor(f), t = f - i;
    const x = this.x[i] + (this.x[i + 1] - this.x[i]) * t, z = this.z[i] + (this.z[i + 1] - this.z[i]) * t;
    let tx = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * t, tz = this.tz[i] + (this.tz[i + 1] - this.tz[i]) * t; const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    return { x, z, tx, tz, nx: -tz, nz: tx };
  }
  // a new line offset sideways by d (+ left), between s0 and s1, every step metres: for walls along a lane
  offsetLine(d, s0 = 0, s1 = this.length, step = 2) {
    const out = [], n = Math.max(1, Math.ceil((s1 - s0) / step));
    for (let k = 0; k <= n; k++) { const p = this.at(s0 + (s1 - s0) * k / n); out.push([p.x + p.nx * d, p.z + p.nz * d]); }
    return out;
  }
  _grid() {
    const G = this.G = 4, R = this.reach;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < this.count; i++) { x0 = Math.min(x0, this.x[i]); x1 = Math.max(x1, this.x[i]); z0 = Math.min(z0, this.z[i]); z1 = Math.max(z1, this.z[i]); }
    this.gx0 = x0 - R - G; this.gz0 = z0 - R - G;
    const W = this.gW = Math.ceil((x1 - x0 + 2 * R + 2 * G) / G) + 1, H = this.gH = Math.ceil((z1 - z0 + 2 * R + 2 * G) / G) + 1;
    const counts = new Uint32Array(W * H + 1), cellsOf = [];
    for (let i = 0; i < this.count - 1; i++) {
      const ax = Math.floor((Math.min(this.x[i], this.x[i + 1]) - this.gx0) / G), bx = Math.floor((Math.max(this.x[i], this.x[i + 1]) - this.gx0) / G);
      const az = Math.floor((Math.min(this.z[i], this.z[i + 1]) - this.gz0) / G), bz = Math.floor((Math.max(this.z[i], this.z[i + 1]) - this.gz0) / G);
      const cs = [];
      for (let cz = az; cz <= bz; cz++) for (let cx = ax; cx <= bx; cx++) { cs.push(cz * W + cx); counts[cz * W + cx + 1]++; }
      cellsOf.push(cs);
    }
    for (let c = 1; c <= W * H; c++) counts[c] += counts[c - 1];
    const fill = counts.slice(0, W * H), segs = new Uint32Array(counts[W * H]);
    cellsOf.forEach((cs, i) => { for (const c of cs) segs[fill[c]++] = i; });
    this.gStart = counts; this.gSegs = segs;
    // near: cells within reach of any segment, so most far queries return at once
    const r = Math.ceil(R / G) + 1, occ = new Uint8Array(W * H), near = this.gNear = new Uint8Array(W * H);
    for (let c = 0; c < W * H; c++) occ[c] = counts[c + 1] > counts[c] ? 1 : 0;
    const tmp = new Uint8Array(W * H);
    for (let z = 0; z < H; z++) { let last = -1e9; for (let x = 0; x < W; x++) { if (occ[z * W + x]) last = x; if (x - last <= r) tmp[z * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (occ[z * W + x]) last = x; if (last - x <= r) tmp[z * W + x] = 1; } }
    for (let x = 0; x < W; x++) { let last = -1e9; for (let z = 0; z < H; z++) { if (tmp[z * W + x]) last = z; if (z - last <= r) near[z * W + x] = 1; } last = 1e9; for (let z = H - 1; z >= 0; z--) { if (tmp[z * W + x]) last = z; if (last - z <= r) near[z * W + x] = 1; } }
  }
  // nearest point within `reach` (or null): { s, d, end } where end is -1 / +1 when the point lies beyond the start / end
  nearest(x, z, reach = this.reach) {
    const G = this.G, W = this.gW, cx = Math.floor((x - this.gx0) / G), cz = Math.floor((z - this.gz0) / G);
    if (cx < 0 || cz < 0 || cx >= W || cz >= this.gH || !this.gNear[cz * W + cx]) return null;
    let best = reach * reach, bi = -1, bt = 0;
    const rMax = Math.ceil(reach / G);
    for (let ring = 0; ring <= rMax; ring++) {
      if ((ring - 1) * G > Math.sqrt(best)) break;
      for (let dz = -ring; dz <= ring; dz++) {
        const zz = cz + dz; if (zz < 0 || zz >= this.gH) continue;
        const stepX = (dz === -ring || dz === ring) ? 1 : 2 * ring || 1;
        for (let dx = -ring; dx <= ring; dx += stepX) {
          const xx = cx + dx; if (xx < 0 || xx >= W) continue;
          const c = zz * W + xx;
          for (let k = this.gStart[c]; k < this.gStart[c + 1]; k++) {
            const i = this.gSegs[k], ax = this.x[i], az = this.z[i], vx = this.x[i + 1] - ax, vz = this.z[i + 1] - az;
            const l2 = vx * vx + vz * vz || 1e-9; let t = ((x - ax) * vx + (z - az) * vz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const ex = x - ax - vx * t, ez = z - az - vz * t, d2 = ex * ex + ez * ez;
            if (d2 < best) { best = d2; bi = i; bt = t; }
          }
          if (ring === 0) break;
        }
      }
    }
    if (bi < 0) return null;
    const ax = this.x[bi], az = this.z[bi], vx = this.x[bi + 1] - ax, vz = this.z[bi + 1] - az, l = Math.hypot(vx, vz) || 1;
    const fx = ax + vx * bt, fz = az + vz * bt;
    const d = ((x - fx) * -vz + (z - fz) * vx) / l;
    // beyond an end: the projection on the end segment's line falls outside it
    const tRaw = ((x - ax) * vx + (z - az) * vz) / (l * l);
    const end = (bi === 0 && tRaw < 0) ? -1 : (bi === this.count - 2 && tRaw > 1) ? 1 : 0;
    return { s: (bi + bt) * this.ds, d: end ? Math.sign(d || 1) * Math.sqrt(best) : d, end, i: bi };
  }
}

// moving average along an array (three passes ~ gaussian)
function blur(a, w) {
  if (w < 1) return a;
  let src = a;
  for (let pass = 0; pass < 3; pass++) {
    const out = new Float64Array(src.length), n = src.length;
    let acc = 0, cnt = 0;
    for (let i = -w; i < n + w; i++) {
      const add = i + w, rem = i - w - 1;
      if (add < n && add >= 0) { acc += src[add]; cnt++; }
      if (rem >= 0 && rem < n) { acc -= src[rem]; cnt--; }
      if (i >= 0 && i < n) out[i] = acc / cnt;
    }
    src = out;
  }
  return src;
}

// ---------------------------------------------------------------- lane knobs
// knobs that change geometry (anything else only touches uniforms)
const FEATURES = ['ripples', 'dust', 'gullies', 'roots', 'litter', 'snow', 'hooves', 'rubble', 'slabs', 'mown', 'drains', 'motes', 'slush'];
const SHAPE_KNOBS = ['tracks', 'trackWidth', 'meander', 'width', 'widthVar', 'shoulder', 'verge', 'vergeRise', 'bank', 'bankSlope', 'sink', 'follow', 'maxGrade', 'camber',
  'rutDepth', 'rutSpread', 'rutVar', 'bumps', 'puddles', 'crownGrass', 'seed'];
// what each kind changes from the knob defaults (presets override again)

// ---------------------------------------------------------------- createLane
export function createLane(line, opts = {}) {
  // opts.laid: the lane is laid ON the host's ground: no cut, no banks, no grade limit; the ribbon follows the land a few centimetres above it and its edges tuck under it
  const { heightAt: baseHeight, tier = 'desktop', groundColour = null, join = null, grids = [], fords = [], laid = false } = opts;
  const baseTerrain = opts.terrainHeightAt || baseHeight;
  let kind = opts.kind || 'tarmac';
  let K = knobValues(laneKnobs, kindDefaults[kind], opts.knobs);
  const U = knobUniforms(laneKnobs, K);
  U.far = uniform(tier === 'phone' ? 60 : 110);
  const step = tier === 'phone' ? 0.9 : 0.4, cols = tier === 'phone' ? 12 : 26;
  const path = new Path(line, { spacing: step, reach: 45 });
  const group = new THREE.Group(); group.name = 'lane';
  let P = null; // profile arrays along the path

  // ---- profile: smoothed ground under the lane, grade-limited, then the lane's own wear along it
  function buildProfile() {
    const n = path.count, ds = path.ds, seed = K.seed * 7.31;
    const g = new Float64Array(n), r = new Float64Array(n), hw = new Float64Array(n);
    const rut = new Float32Array(n), pud = new Float32Array(n * 2), wear = new Float32Array(n), crown = new Float32Array(n);
    // one value per path sample (every path.ds m), written here, read by sample() for the ribbon and heightAt:
    //   g: ground under the lane, m (new)   r: road surface height, smoothed and grade-limited, m (ours: height, absolute)
    //   hw: half width, m (new)   rut: 0..1.4 rut depth factor   pud: 0..puddles, two per sample, right then left (ours: wetness)
    //   wear: 0.35..1.25 (ours: wear)   crown: 0..1 grass down the middle (ours: growth)
    for (let i = 0; i < n; i++) {
      const s = i * ds, x = path.x[i], z = path.z[i], nx = -path.tz[i], nz = path.tx[i], o = K.width * 0.6;
      g[i] = (2 * baseHeight(x, z) + baseHeight(x + nx * o, z + nz * o) + baseHeight(x - nx * o, z - nz * o)) / 4;
      hw[i] = K.width / 2 * (1 + K.widthVar * (fbm(s / 40, seed, 3) - 0.5) * 2);
      rut[i] = Math.max(0, Math.min(1.4, 1 + K.rutVar * (fbm(s / 25, seed, 5) - 0.5) * 2.4));
      wear[i] = 0.35 + 0.9 * fbm(s / 30, seed, 6);
      crown[i] = Math.min(1, Math.max(0, 0.25 + 1.2 * (fbm(s / 45, seed, 8) - 0.35)));
      for (let side = 0; side < 2; side++) pud[i * 2 + side] = K.puddles * smooth(0.45, 0.75, noise(s / 9, seed + side * 3.7, 9) * 0.7 + fbm(s / 60, seed, 10) * 0.5);
    }
    const sm = blur(g, Math.round(K.follow / ds / 1.7));
    for (let i = 0; i < n; i++) r[i] = sm[i];
    const gmax = K.maxGrade * ds;
    for (let i = 1; i < n; i++) r[i] = Math.min(r[i - 1] + gmax, Math.max(r[i - 1] - gmax, r[i]));
    for (let i = n - 2; i >= 0; i--) r[i] = Math.min(r[i + 1] + gmax, Math.max(r[i + 1] - gmax, r[i]));
    // holloways: worn deeper where the lane climbs, never below the smoothed ground by more than `sink`
    for (let i = 0; i < n; i++) r[i] -= K.sink * (0.55 + 0.9 * fbm(i * ds / 70, seed, 11)) + fordCut(i * ds, 0);
    // a branch lane meets the main lane: flare its mouth and blend into the main surface
    if (join) for (let i = 0; i < n; i++) { const toEnd = path.length - i * ds; hw[i] *= 1 + 1.6 * smooth(14, 0, toEnd) ** 2; }
    P = { g, r, hw, rut, pud, wear, crown };
  }
  const sample = (s) => {
    const f = Math.min(path.count - 1.000001, Math.max(0, s / path.ds)), i = Math.floor(f), t = f - i;
    const L = (a) => a[i] + (a[i + 1] - a[i]) * t;
    return { r: L(P.r), hw: L(P.hw), rut: L(P.rut), wear: L(P.wear), crown: L(P.crown), pudL: P.pud[i * 2], pudR: P.pud[i * 2 + 1], i };
  };
  const rutSpreadAt = hw => Math.min(K.rutSpread, Math.max(0.3, hw - 0.3));
  // worn lines across the lane: their offsets wander along s by the same noise the shader uses
  const trackBase = rs => { const n = Math.round(K.tracks); return n === 1 ? [0] : n === 2 ? [-rs, rs] : n === 3 ? [-rs * 1.2, 0, rs * 1.2] : [-rs * 1.5, -rs * 0.5, rs * 0.5, rs * 1.5]; };
  const trackDist = (s, d, hw) => { let m = Infinity; trackBase(rutSpreadAt(hw)).forEach((b, i) => { m = Math.min(m, Math.abs(d - b - (K.meander > 0 ? (fbm(s / 14, i * 3.1 + K.seed, 13) - 0.5) * K.meander * 2 : 0))); }); return m; };
  // fords: the lane dips into a stream bed that runs across it
  const fordCut = (s, d) => { let c = 0; for (const fs of fords) c = Math.max(c, 0.6 * smooth(9, 2, Math.abs(s - fs)) * (1 - smooth(14, 30, Math.abs(d)))); return c; };
  // height of the cut at (s, d) over natural ground g; noRut gives the surface without ruts (puddle level)
  function crossY(S, s, d, g, x, z) {
    if (laid) {
      const a = Math.abs(d), hw = S.hw, on = 1 - smooth(hw - 0.05, hw + K.shoulder, a), rutG = Math.exp(-((trackDist(s, d, hw) / (K.trackWidth * 0.7)) ** 2)) * S.rut;
      return g + on * (0.07 + K.camber * (1 - Math.min(1, a / hw) ** 2) * 0.6 + K.bumps * (fbm(s * 0.9, d * 0.9 + K.seed, 12) - 0.5) - Math.min(0.045, K.rutDepth * rutG));
    }
    const a = Math.abs(d), hw = S.hw, sh = K.shoulder, rs = rutSpreadAt(hw);
    const top = S.r + K.vergeRise;
    if (a <= hw + sh) {
      const crown = K.camber * (1 - Math.min(1, a / hw) ** 2);
      const rutG = Math.exp(-((trackDist(s, d, hw) / (K.trackWidth * 0.7)) ** 2)) * S.rut;
      const hump = kind === 'field' && Math.round(K.tracks) === 2 ? 0.05 * (1 - smooth(0, rs * 0.75, a)) * S.crown : 0;
      const lumps = K.bumps * (fbm(s * 0.9, d * 0.9 + K.seed, 12) - 0.5) * 2;
      let y = S.r + crown + hump + lumps - K.rutDepth * rutG;
      // puddles: water lies flat in the deepest part of the rut
      const pud = d > 0 ? S.pudL : S.pudR;
      if (pud > 0.05 && K.rutDepth > 0.004) { const level = S.r + crown + lumps * 0.3 - K.rutDepth * S.rut * (1 - 0.55 * pud); y = Math.max(y, level); }
      if (a > hw) { const t = smooth(0, sh, a - hw); y = y * (1 - t) + (top - 0.01) * t - 0.02 * Math.sin(Math.PI * Math.min(1, (a - hw) / sh)); }
      return y;
    }
    // verge then bank down (or up) to the land; a branch blends into the main lane near its end
    const b0 = hw + sh + K.verge;
    if (a <= b0) return top;
    const delta = g - top, bw = K.bank + Math.abs(delta) / K.bankSlope, t = (a - b0) / bw;
    if (t >= 1) return g;
    const u = t * t * t * (t * (t * 6 - 15) + 10);
    return top + delta * u;
  }
  // a free end (not joining another lane) eases the cut back to the land over its last 12 m, so there is no cliff
  const endFade = s => Math.max(smooth(12, 0, s), join ? 0 : smooth(path.length - 12, path.length, s));
  const corridor = () => Math.min(44, K.width / 2 * (1 + K.widthVar) * (join ? 2.6 : 1) + K.shoulder + K.verge + K.bank + 3 + (Math.abs(K.sink) + 4) / K.bankSlope + (fords.length ? 30 : 0));
  // the surface you stand on, for any point; falls back to the land outside the corridor
  function heightAt(x, z) {
    if (laid) return baseHeight(x, z);
    let g = baseHeight(x, z);
    const q = path.nearest(x, z, corridor());
    if (!q || q.end) return g;
    g -= fordCut(q.s, q.d);
    const S = sample(q.s);
    let y = crossY(S, q.s, q.d, g, x, z);
    if (join) y = y + (g - y) * smooth(path.length - 7, path.length - 0.5, q.s);
    return y + (g - y) * endFade(q.s);
  }
  // how far the host terrain must sit below the surface here (under the ribbon, and in a cattle-grid pit)
  function sinkAt(x, z) {
    if (laid) return 0;
    const q = path.nearest(x, z, corridor());
    if (!q || q.end) return 0;
    const S = sample(q.s), E = S.hw + K.shoulder;
    let k = 0.22 * (1 - smooth(E - 0.25, E + 0.08, Math.abs(q.d)));
    for (const gs of grids) if (Math.abs(q.s - gs) < 1.9 && Math.abs(q.d) < S.hw + 0.4) k = Math.max(k, 0.75);
    if (join) k *= 1 - smooth(path.length - 4, path.length - 1.5, q.s);
    return k;
  }
  const terrainHeightAt = (x, z) => heightAt(x, z) - Math.max(sinkAt(x, z), baseHeight(x, z) - baseTerrain(x, z));

  // ---- the ribbon: dense strip over surface + shoulder, outer edge tucked 2 cm under the terrain
  let material = null;
  const hostRanges = []; // setHost() calls, re-applied whenever the ribbon is rebuilt
  function buildRibbon() {
    for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); }
    const n = path.count, C = cols + 1;
    const pos = new Float32Array(n * C * 3), lw = new Float32Array(n * C * 4), lx = new Float32Array(n * C * 4), nor = new Float32Array(n * C * 3);
    const holes = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const s = i * path.ds, S = sample(s), E = S.hw + K.shoulder + 0.1, nx = -path.tz[i], nz = path.tx[i];
      for (const gs of grids) if (Math.abs(s - gs) < 1.5) holes[i] = 1;
      for (let c = 0; c < C; c++) {
        const u = c / cols * 2 - 1, d = u * E, x = path.x[i] + nx * d, z = path.z[i] + nz * d, k = i * C + c;
        let y = crossY(S, s, d, baseHeight(x, z) - fordCut(s, d), x, z);
        if (join) { const toEnd = path.length - s; y = y + (baseHeight(x, z) - y) * smooth(7, 0.5, toEnd) - 0.012 * smooth(9, 5, toEnd); }
        y += (baseHeight(x, z) - y) * endFade(s);
        if (c === 0 || c === cols) y -= 0.02;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        // lw.x: s, arc length along the lane, m, 0..length (new: curveu in metres), read by the ribbon shader and paintHost
        // lw.y: across, signed distance from the centre line, m, +-(hw + shoulder + 0.1), + is the left side (ours: across)
        // lw.z: hw, half width of the surface here, m, ~0.9..4 (new), read by the ribbon shader for the edge
        // lw.w: rutSpread, distance of each wheel track from the centre, m, 0.3..rutSpread knob (new)
        lw[k * 4] = s; lw[k * 4 + 1] = d; lw[k * 4 + 2] = S.hw; lw[k * 4 + 3] = rutSpreadAt(S.hw);
        // lx.x: rut, depth factor of the wheel ruts, 0..1.4 (new), lx.y: puddles on this side, 0..puddles knob (ours: wetness)
        // lx.z: wear, how worn the surface is, 0.35..1.25 (ours: wear), lx.w: crown, grass down the middle, 0..1 (ours: growth)
        // all written here from the profile, read by the ribbon shader
        lx[k * 4] = S.rut; lx[k * 4 + 1] = d > 0 ? S.pudL : S.pudR; lx[k * 4 + 2] = S.wear; lx[k * 4 + 3] = S.crown;
      }
    }
    // normals from the whole grid, so chunk seams match
    for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) {
      const k = i * C + c, a = Math.max(0, i - 1) * C + c, b = Math.min(n - 1, i + 1) * C + c, l = i * C + Math.max(0, c - 1), r = i * C + Math.min(cols, c + 1);
      const ax = pos[b * 3] - pos[a * 3], ay = pos[b * 3 + 1] - pos[a * 3 + 1], az = pos[b * 3 + 2] - pos[a * 3 + 2];
      const cx = pos[l * 3] - pos[r * 3], cy = pos[l * 3 + 1] - pos[r * 3 + 1], cz = pos[l * 3 + 2] - pos[r * 3 + 2];
      let nx = ay * cz - az * cy, ny = az * cx - ax * cz, nz = ax * cy - ay * cx; const ln = Math.hypot(nx, ny, nz) || 1;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      nor[k * 3] = nx / ln; nor[k * 3 + 1] = ny / ln; nor[k * 3 + 2] = nz / ln;
    }
    const rowsPer = tier === 'phone' ? 60 : 128;
    for (let i0 = 0; i0 < n - 1; i0 += rowsPer) {
      const i1 = Math.min(n - 1, i0 + rowsPer), rows = i1 - i0 + 1;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(i0 * C * 3, (i1 + 1) * C * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor.slice(i0 * C * 3, (i1 + 1) * C * 3), 3));
      geo.setAttribute('lw', new THREE.BufferAttribute(lw.slice(i0 * C * 4, (i1 + 1) * C * 4), 4));
      geo.setAttribute('lx', new THREE.BufferAttribute(lx.slice(i0 * C * 4, (i1 + 1) * C * 4), 4));
      paintHost(addHost(geo), i => geo.attributes.lw.array[i * 4], hostRanges);
      const idx = [];
      for (let r = 0; r < rows - 1; r++) {
        if (holes[i0 + r] && holes[i0 + r + 1]) continue;
        for (let c = 0; c < cols; c++) { const a = r * C + c, b = a + 1, d = a + C, e = d + 1; idx.push(a, b, d, b, e, d); }
      }
      geo.setIndex(idx); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material); mesh.receiveShadow = true; mesh.name = 'lane-ribbon';
      group.add(mesh);
    }
  }

  // ---- surface shaders: one per kind
  const soilAt = Fn(([wp, detail]) => {
    const big = tFbm({ p: wp.mul(0.21), salt: 21 }), fine = tNoise({ p: wp.mul(9), salt: 22 });
    const pebble = tCell({ p: wp.mul(26), salt: 23, jit: 0.9 });
    const peb = smoothstep(0.3, 0.2, pebble.x).mul(select(pebble.z.lessThan(0.35), float(1), float(0))).mul(detail);
    const base = U.soil.mul(big.mul(0.5).add(0.75)).mul(fine.sub(0.5).mul(0.18).mul(detail).add(1));
    return mix(base, U.surface2.mul(pebble.z.mul(0.5).add(0.6)), peb.mul(0.5));
  });
  const grassAt = (wp) => groundColour ? groundColour(wp) : U.grass.mul(tFbm({ p: wp.mul(0.15), salt: 31 }).mul(0.4).add(0.8));
  // the ground beside the surface, e0 metres past the nominal edge: trodden soil and grit giving way to grass.
  // It uses only world position and e0, so the host terrain (verge.js) draws exactly the same thing past the ribbon.
  const edgeGround = Fn(([wp, e0, detail]) => {
    const n = tNoise({ p: wp.mul(1.1), salt: 24 }), n2 = tNoise({ p: wp.mul(4.3), salt: 25 });
    const reach = U.shoulder.mul(n.mul(0.9).add(0.35));
    const soilAmt = smoothstep(reach, reach.mul(0.25), e0.add(n2.sub(0.5).mul(0.12))).mul(U.edgeWear.mul(0.5).add(0.5)).toVar();
    const g = vec3(grassAt(wp)).mul(n2.sub(0.5).mul(0.2).mul(detail).add(1));
    // dust, leaves and snow reach the verge too; each is compiled in only when its feature is on
    let c = mix(g, soilAt(wp, detail), soilAmt);
    if (K.dust > 0) c = mix(c, U.surface2.mul(0.9), U.dust.mul(smoothstep(2.5, 0.0, e0)).mul(0.55));
    if (K.litter > 0) c = mix(c, U.litterColour.mul(n2.mul(0.5).add(0.6)), U.litter.mul(smoothstep(0.55, 0.75, n)).mul(0.6));
    if (K.snow > 0) c = mix(c, vec3(0.9, 0.92, 0.96), smoothstep(0.25, 0.55, U.snow.add(n.sub(0.5).mul(0.5))));
    return c;
  });

  function buildMaterial() {
    material?.dispose();
    material = surfaceMaterial(() => {
      const lw = attribute('lw', 'vec4'), lx = attribute('lx', 'vec4');
      const s = lw.x, d = lw.y, hw = lw.z, rs = lw.w;
      const a = abs(d).toVar(), wp = positionWorld.xz.toVar();
      const dist = length(positionView).toVar();
      const detail = smoothstep(U.far, U.far.mul(0.2), dist).toVar();
      const sideSalt = select(d.greaterThan(0), float(1), float(2));
      // ragged edge: where the surface stops and the shoulder starts
      const rag = tFbm({ p: vec2(s.mul(0.6), sideSalt.mul(13)), salt: 3 }), rag2 = tNoise({ p: vec2(s.mul(3.5), sideSalt.mul(7)), salt: 4 });
      const edgeIn = hw.sub(a).sub(U.edgeWear.mul(lx.z).mul(rag.mul(0.5).add(rag2.mul(0.14)))).toVar();
      const onSurf = smoothstep(-0.015, 0.02, edgeIn).toVar();
      let td = float(1e3);
      const nT = Math.round(K.tracks), baseT = nT === 1 ? [0] : nT === 2 ? [-1, 1] : nT === 3 ? [-1.2, 0, 1.2] : [-1.5, -0.5, 0.5, 1.5];
      // the wandering is compiled in only when the lines wander
      baseT.forEach((b, i) => { td = min(td, abs(d.sub(rs.mul(b)).sub(K.meander > 0 ? tFbm({ p: vec2(s.div(14), U.seed.add(i * 3.1)), salt: 13 }).sub(0.5).mul(U.meander).mul(2) : float(0)))); });
      td = td.toVar();
      const rutX = td.div(U.trackWidth.mul(0.7));
      const rutG = exp(rutX.mul(rutX).negate()).mul(lx.x).toVar();
      const crownBand = U.crownGrass.mul(lx.w).mul(smoothstep(rs.mul(0.62), rs.mul(0.25), a)).toVar();
      const big = tFbm({ p: wp.mul(0.18), salt: 11 }).toVar();
      const blotch = big.sub(0.5).mul(U.colourVar).mul(0.6).add(1).toVar();
      let albedo, rough, h;
      let emissive = vec3(0);
      const soil = soilAt(wp, detail).toVar();
      const grass = vec3(grassAt(wp)).toVar();
      const beside = edgeGround(wp, a.sub(hw), detail).toVar();

      if (kind === 'tarmac' || kind === 'pearl') {
        const g = U.grain.mul(70).add(70);
        const agg = tNoise({ p: wp.mul(g), salt: 13 }), agg2 = tNoise({ p: wp.mul(g.mul(2.3)), salt: 14 });
        const chip = smoothstep(0.68, 0.84, agg).mul(detail).mul(0.6);
        let base = U.surface.mul(blotch).mul(agg2.sub(0.5).mul(0.25).mul(detail).add(1));
        base = mix(base, U.surface2, chip.mul(0.45));
        // polished wheel tracks, newer patches, cracks, crumbling at the edge
        base = base.mul(float(1).add(rutG.mul(0.1)));
        const pc = vec2(s.div(5.5), d.add(hw).div(1.3));
        const pr = tRnd({ c: pc, salt: 41 }), pl = fract(pc).add(tNoise({ p: wp.mul(1.7), salt: 45 }).sub(0.5).mul(0.1)), pm = tRnd({ c: pc, salt: 42 }).mul(0.25).add(0.05);
        const inPatch = smoothstep(pm, pm.add(0.02), pl.x).mul(smoothstep(pm, pm.add(0.02), pl.y)).mul(smoothstep(pm, pm.add(0.02), float(1).sub(pl.x)))
          .mul(smoothstep(pm, pm.add(0.02), float(1).sub(pl.y))).mul(select(pr.lessThan(U.patches.mul(0.35)), float(1), float(0))).toVar();
        base = mix(base, U.surface.mul(0.8).mul(tNoise({ p: wp.mul(1.3), salt: 43 }).mul(0.2).add(0.9)).mul(agg2.sub(0.5).mul(0.15).add(1)), inPatch.mul(0.85));
        const ck = tFbm({ p: wp.mul(0.9), salt: 15 }).sub(0.5).abs();
        const crack = smoothstep(0.016, 0.004, ck).mul(smoothstep(1.1, 0.05, edgeIn).mul(0.8).add(0.2)).mul(detail).mul(float(1).sub(inPatch)).mul(lx.z).toVar();
        const crumb = smoothstep(0.1, 0.0, edgeIn.sub(tNoise({ p: wp.mul(13), salt: 16 }).mul(0.12))).mul(U.edgeWear);
        base = mix(base, base.mul(0.45), crack);
        // potholes: hollows with soil and water in them
        const ph = tCell({ p: wp.mul(0.45), salt: 17, jit: 0.9 });
        const hole = smoothstep(0.2, 0.12, ph.x).mul(select(ph.z.lessThan(U.potholes.mul(0.25)), float(1), float(0))).mul(smoothstep(0.1, 0.4, edgeIn)).toVar();
        base = mix(base, mix(base, soil.mul(0.6), 0.6), hole);
        // painted edge lines, worn where wheels cross them
        const lineMask = smoothstep(0.012, 0, abs(a.sub(hw.sub(0.22))).sub(0.05)).mul(U.lines)
          .mul(smoothstep(0.25, 0.6, tFbm({ p: vec2(s.mul(0.8), sideSalt), salt: 18 }).add(0.25))).toVar();
        base = mix(base, vec3(0.78, 0.78, 0.74), lineMask.mul(0.85));
        if (kind === 'pearl') {
          // pale pearl: soft colour shift with the angle, faint sparkle, light along both edges
          const ndv = max(dot(NV, normalize(positionView.negate())), 0);
          const irid = cos(vec3(0, 2.1, 4.2).add(ndv.mul(5).add(big.mul(3)))).mul(0.5).add(0.5);
          base = mix(U.surface.mul(agg2.sub(0.5).mul(0.05).add(1)), U.surface.mul(irid.mul(0.25).add(0.82)), U.sheen.mul(0.6));
          const sp = tCell({ p: wp.mul(38), salt: 19, jit: 1 });
          emissive = U.glowColour.mul(smoothstep(0.08, 0.02, sp.x).mul(select(sp.z.greaterThan(0.93), float(1), float(0))).mul(detail).mul(0.6));
          const glowE = exp(max(edgeIn, 0).div(0.22).negate()).mul(onSurf).mul(0.9).add(exp(abs(edgeIn).div(0.05).negate()).mul(0.7));
          emissive = emissive.add(U.glowColour.mul(glowE.mul(U.glow)));
        }
        albedo = base;
        rough = float(0.88).sub(rutG.mul(0.22)).sub(chip.mul(0.08)).add(crack.mul(0.1));
        h = agg.mul(0.0015).mul(detail).sub(crack.mul(0.004)).add(inPatch.mul(0.003)).sub(hole.mul(0.035)).sub(crumb.mul(0.012));
        // a broken edge shows soil through it
        albedo = mix(albedo, soil, crumb.mul(0.7).mul(onSurf));
        if (kind === 'tarmac') rough = mix(rough, float(0.95), hole);
        // concrete gutter (Japanese country roads): a pale strip with a dark slot at its edge
        if (K.gutter > 0.5) {
          const gm = smoothstep(hw.sub(0.05), hw, a).mul(smoothstep(hw.add(0.36), hw.add(0.34), a));
          albedo = mix(albedo, vec3(0.42, 0.41, 0.38).mul(tNoise({ p: wp.mul(4), salt: 44 }).mul(0.2).add(0.85)), gm);
          albedo = mix(albedo, vec3(0.03), smoothstep(hw.add(0.1), hw.add(0.12), a).mul(smoothstep(hw.add(0.27), hw.add(0.25), a)));
        }
        // wet hole: water lies in it
        const water = hole.mul(smoothstep(0.1, 0.4, U.puddles.add(U.wetness))).toVar();
        h = mix(h, float(-0.03), water);
        albedo = mix(albedo, vec3(0.012, 0.014, 0.016), water.mul(0.85));
        rough = mix(rough, float(0.03), water);
        emissive = emissive.add(skySheen(U.sky, NV, water));
      } else if (kind === 'gravel' || kind === 'dirt' || kind === 'field') {
        const isGravel = kind === 'gravel', isField = kind === 'field';
        const sz = U.grain.mul(isGravel ? 0.05 : 0.08).add(isGravel ? 0.02 : 0.03);
        const st = tCell({ p: wp.div(sz), salt: 51, jit: 0.85 }).toVar();
        // loose stones gather on the crown and at the edges; the wheel tracks are packed fines
        const loose = float(1).sub(rutG.mul(1.2)).clamp(0, 1).mul(isGravel ? 0.9 : 0.35).add(isGravel ? 0.15 : 0.05).toVar();
        const stone = smoothstep(0.42, 0.3, st.x).mul(select(st.z.lessThan(loose), float(1), float(0))).mul(detail).toVar();
        const fines = (isGravel ? U.surface : U.surface).mul(blotch).mul(float(1).sub(rutG.mul(isGravel ? 0.12 : 0.22))).toVar();
        let base = mix(fines, U.surface2.mul(st.z.mul(0.5).add(0.6)), stone.mul(isGravel ? 0.8 : 0.5));
        // tyre tread in the ruts of dirt tracks
        const tread = smoothstep(0.35, 0.65, fract(s.mul(5.5).add(tNoise({ p: vec2(s.mul(0.3), d), salt: 52 })))).mul(rutG).mul(detail).mul(isGravel ? 0.2 : 0.8);
        base = base.mul(float(1).sub(tread.mul(0.12)));
        albedo = base;
        rough = float(0.92).sub(rutG.mul(0.08));
        h = stone.mul(st.x.mul(-1).add(0.42).mul(0.04)).add(tread.mul(0.003)).add(tNoise({ p: wp.mul(3.1), salt: 53 }).mul(0.006).mul(detail));
        if (isField) {
          // two bare strips worn by wheels, grass everywhere else
          const strip = smoothstep(U.trackWidth, U.trackWidth.mul(0.47), td.add(tNoise({ p: vec2(s.mul(1.4), sideSalt.mul(3)), salt: 54 }).mul(0.12))).mul(lx.x.clamp(0, 1).mul(0.5).add(0.5)).toVar();
          const streak = tNoise({ p: vec2(s.mul(2.5), d.mul(26)), salt: 55 });
          const dry = smoothstep(0.55, 0.85, tFbm({ p: wp.mul(0.3), salt: 56 })).mul(0.4).add(crownBand.mul(0.25));
          const g2 = mix(grass, vec3(0.42, 0.38, 0.22), dry).mul(streak.sub(0.5).mul(0.35).mul(detail).add(1));
          albedo = mix(g2, albedo, strip);
          rough = mix(float(0.85), rough, strip);
          h = mix(streak.mul(0.01).mul(detail), h, strip);
        }
      } else if (kind === 'cobble') {
        // setts in courses across the street, staggered, with soil and moss in the joints
        const L = U.grain.mul(0.16).add(0.12), W = L.mul(1.3);
        const row = floor(s.div(L)).toVar();
        const off = tRnd({ c: vec2(row, 3), salt: 61 }).mul(W);
        const col = floor(d.add(off).div(W));
        const cell = vec2(row, col).toVar();
        const lp = vec2(fract(s.div(L)).sub(0.5).mul(L), fract(d.add(off).div(W)).sub(0.5).mul(W));
        const jx = tRnd({ c: cell, salt: 62 }).mul(0.012).add(0.008), jy = tRnd({ c: cell, salt: 63 }).mul(0.012).add(0.008);
        const q = abs(lp).sub(vec2(L.mul(0.5).sub(jx), W.mul(0.5).sub(jy))).add(0.02);
        const sd = length(max(q, vec2(0))).add(min(max(q.x, q.y), 0)).sub(0.02).toVar();
        const isStone = smoothstep(0.003, -0.004, sd).toVar();
        const shade = tRnd({ c: cell, salt: 64 }).toVar();
        const stoneCol = mix(U.surface, U.surface2, shade).mul(tNoise({ p: wp.mul(25), salt: 65 }).sub(0.5).mul(0.25).add(1)).mul(blotch);
        const joint = mix(soil.mul(0.55), grass.mul(0.6), smoothstep(0.4, 0.7, tFbm({ p: wp.mul(0.7), salt: 66 })).mul(U.crownGrass.add(0.2)));
        // worn tops are polished where wheels run
        albedo = mix(joint, stoneCol.mul(float(1).add(rutG.mul(0.12))), isStone);
        rough = mix(float(0.95), float(0.62).sub(rutG.mul(0.2)), isStone);
        h = isStone.mul(smoothstep(0, -0.05, sd).mul(0.014).mul(shade.mul(0.5).add(0.75))).sub(float(1).sub(isStone).mul(0.006));
        // edge setts give way to soil
        albedo = mix(soil, albedo, onSurf);
        const jw = float(1).sub(isStone).mul(U.puddles.mul(0.7).add(U.wetness)).clamp(0, 1);
        rough = mix(rough, float(0.08), jw.mul(0.8));
        emissive = skySheen(U.sky, NV, jw.mul(0.6));
      }

      // ---- optional features, compiled only when their knob is above zero
      const on = key => K[key] > 0;
      if (kind === 'field' && on('mown')) {
        const band = floor(d.add(hw).div(1.3)), par = band.sub(floor(band.div(2)).mul(2));
        albedo = albedo.mul(par.mul(2).sub(1).mul(U.mown).mul(0.09).add(1));
      }
      if (on('dust')) {
        const dusty = U.dust.mul(float(1).sub(rutG.mul(0.5))).mul(tFbm({ p: wp.mul(0.5), salt: 124 }).mul(0.6).add(0.5)).clamp(0, 1);
        albedo = mix(albedo, U.surface2.mul(0.95), dusty.mul(0.6)); h = h.mul(float(1).sub(dusty.mul(0.6)));
      }
      if (on('ripples')) {
        const rr = sin(s.mul(9.0).add(tNoise({ p: vec2(s.mul(0.15), d.mul(0.4)), salt: 101 }).mul(3))).mul(U.ripples).mul(onSurf).mul(float(1).sub(rutG.mul(0.3)));
        h = h.add(rr.mul(0.01)); albedo = albedo.mul(rr.mul(0.05).add(1));
      }
      if (on('gullies')) {
        const gl = smoothstep(0.04, 0.0, abs(tFbm({ p: vec2(s.mul(0.22), d.mul(2.6)), salt: 102 }).sub(0.5))).mul(U.gullies).mul(onSurf).toVar();
        h = h.sub(gl.mul(0.05)); albedo = mix(albedo, albedo.mul(0.55).add(U.surface2.mul(0.12)), gl); rough = mix(rough, float(0.95), gl);
      }
      if (on('rubble')) {
        const patch = smoothstep(0.58, 0.68, tFbm({ p: wp.mul(0.3), salt: 103 })).mul(U.rubble.mul(1.5).min(1)).mul(onSurf);
        const rc = tCell({ p: wp.mul(10), salt: 104, jit: 0.9 });
        const stone = smoothstep(0.42, 0.3, rc.x).mul(patch).toVar();
        const rcol = select(rc.z.lessThan(0.3), vec3(0.42, 0.17, 0.11), select(rc.z.lessThan(0.55), vec3(0.4, 0.39, 0.37), select(rc.z.lessThan(0.75), vec3(0.06, 0.06, 0.065), vec3(0.58, 0.56, 0.52))));
        albedo = mix(mix(albedo, albedo.mul(0.8), patch.mul(0.4)), rcol.mul(tNoise({ p: wp.mul(40), salt: 105 }).mul(0.3).add(0.8)), stone);
        h = h.add(stone.mul(0.02).mul(smoothstep(0.42, 0.1, rc.x)));
      }
      if (on('hooves')) {
        const hc = tCell({ p: vec2(s, d).mul(3.4), salt: 106, jit: 0.8 });
        const hp = smoothstep(0.2, 0.15, hc.x).mul(smoothstep(0.05, 0.1, hc.x)).mul(select(hc.z.lessThan(U.hooves.mul(0.7)), float(1), float(0)))
          .mul(smoothstep(hw.mul(0.8), hw.mul(0.35), a)).mul(onSurf).toVar();
        h = h.sub(hp.mul(0.014)); albedo = albedo.mul(float(1).sub(hp.mul(0.3)));
      }
      if (on('slabs')) {
        const row = floor(s.div(0.95)), lp = fract(s.div(0.95));
        const wob = tRnd({ c: vec2(row, 1), salt: 107 }).sub(0.5).mul(0.15), half = tRnd({ c: vec2(row, 2), salt: 108 }).mul(0.15).add(0.32);
        const inS = smoothstep(0.02, 0.06, lp).mul(smoothstep(0.98, 0.94, lp)).mul(smoothstep(half, half.sub(0.03), abs(d.sub(wob))))
          .mul(select(tRnd({ c: vec2(row, 3), salt: 109 }).lessThan(U.slabs), float(1), float(0))).toVar();
        albedo = mix(albedo, U.surface2.mul(tRnd({ c: vec2(row, 4), salt: 110 }).mul(0.35).add(0.6)).mul(tNoise({ p: wp.mul(18), salt: 111 }).mul(0.2).add(0.9)), inS);
        rough = mix(rough, float(0.8), inS); h = h.add(inS.mul(0.03));
      }
      if (on('drains')) {
        const row = floor(s.div(22)), s0 = row.add(tRnd({ c: vec2(row, 5), salt: 112 }).mul(0.6).add(0.2)).mul(22);
        const dd = abs(s.sub(s0).sub(d.mul(0.55))), exists = select(tRnd({ c: vec2(row, 6), salt: 113 }).lessThan(U.drains), float(1), float(0));
        const chan = smoothstep(0.09, 0.04, dd).mul(exists).toVar(), rim = max(smoothstep(0.2, 0.13, dd).mul(exists).sub(chan), 0).toVar();
        albedo = mix(mix(albedo, U.surface2.mul(0.8), rim), vec3(0.05, 0.045, 0.04), chan); h = h.add(rim.mul(0.025)).sub(chan.mul(0.06));
      }
      if (on('roots')) {
        const row = floor(s.div(1.7)), r1 = tRnd({ c: vec2(row, 7), salt: 114 }), r2 = tRnd({ c: vec2(row, 8), salt: 115 });
        const sr = row.add(r1.mul(0.6).add(0.2)).mul(1.7).add(sin(d.mul(1.4).add(r2.mul(6))).mul(0.3)).add(tNoise({ p: vec2(d.mul(2.2), row), salt: 116 }).sub(0.5).mul(0.3));
        const w = r2.mul(0.05).add(0.035), rd = abs(s.sub(sr)).div(w).clamp(0, 1);
        const root = smoothstep(1, 0.4, rd).mul(select(r1.lessThan(U.roots), float(1), float(0))).toVar();
        albedo = mix(albedo, vec3(0.16, 0.11, 0.07).mul(tNoise({ p: vec2(d.mul(12), s.mul(3)), salt: 117 }).mul(0.4).add(0.8)), root);
        h = h.add(root.mul(0.035).mul(float(1).sub(rd.mul(rd)))); rough = mix(rough, float(0.7), root);
      }
      if (on('litter')) {
        const lc = tCell({ p: wp.mul(16), salt: 118, jit: 1 });
        const leaf = smoothstep(0.33, 0.2, lc.x).mul(select(lc.z.lessThan(U.litter.mul(smoothstep(hw.mul(0.2), hw.add(0.3), a).mul(0.6).add(0.4))), float(1), float(0))).toVar();
        albedo = mix(mix(albedo, U.litterColour.mul(0.7), U.litter.mul(0.35).mul(tFbm({ p: wp.mul(0.4), salt: 125 }))), U.litterColour.mul(fract(lc.z.mul(7)).mul(0.8).add(0.6)), leaf);
        h = h.add(leaf.mul(0.004));
      }
      if (kind !== 'tarmac' && kind !== 'pearl') {
        // water standing flat in the deepest part of the ruts, with a dark wet rim
        const pn = tNoise({ p: wp.mul(1.6), salt: 71 }).sub(0.5).mul(0.35);
        const depth = rutG.mul(lx.y).mul(1.25).add(pn);
        const water = smoothstep(0.42, 0.55, depth).mul(select(lx.y.greaterThan(0.02), float(1), float(0))).toVar();
        const wetRim = smoothstep(0.2, 0.45, depth).mul(float(1).sub(water));
        albedo = mix(albedo, albedo.mul(0.55), wetRim.add(U.wetness.mul(0.6)).clamp(0, 1));
        rough = mix(rough, float(0.35), wetRim);
        albedo = mix(albedo, vec3(0.01, 0.012, 0.012), water.mul(0.9));
        rough = mix(rough, float(0.03), water);
        h = mix(h, tNoise({ p: wp.mul(6), salt: 72 }).mul(0.0006), water);
        emissive = emissive.add(skySheen(U.sky, NV, water.add(wetRim.mul(0.15))));
      }
      if (on('slush')) {
        // SLUSH, the thaw or the rain-soaked churn: grey-brown mud kneaded wet, films of meltwater lying in the dips and lumps of half-melted churn between them
        const sn = tFbm({ p: wp.mul(1.3), salt: 131 }), sl = U.slush.mul(onSurf);
        const film = smoothstep(0.38, 0.62, sn.add(rutG.mul(0.35)).add(U.slush.mul(0.5)).sub(0.25)).mul(sl).toVar();
        albedo = mix(albedo, albedo.mul(0.55).add(vec3(0.075, 0.068, 0.06)), sl.mul(0.8));
        albedo = mix(albedo, vec3(0.2, 0.185, 0.17).mul(tNoise({ p: wp.mul(5), salt: 132 }).mul(0.3).add(0.85)), film.mul(0.75));
        rough = mix(rough.mul(float(1).sub(sl.mul(0.4))), float(0.05), film);
        h = mix(h.add(tNoise({ p: wp.mul(9), salt: 133 }).mul(0.012).mul(sl)), tNoise({ p: wp.mul(6), salt: 72 }).mul(0.0006), film);
        emissive = emissive.add(skySheen(U.sky, NV, film.mul(0.8)));
      }
      if (kind !== 'pearl' && kind !== 'field') {
        // grass and moss down the middle
        const cg = smoothstep(0.45, 0.62, crownBand.add(tNoise({ p: wp.mul(2.2), salt: 81 }).sub(0.5).mul(0.5))).toVar();
        albedo = mix(albedo, grass.mul(tNoise({ p: vec2(s.mul(3), d.mul(20)), salt: 82 }).mul(0.35).add(0.75)), cg);
        rough = mix(rough, float(0.9), cg);
        h = mix(h, tNoise({ p: wp.mul(18), salt: 83 }).mul(0.006).mul(detail), cg);
      }
      // the shoulder: bare trodden earth, the same soil the terrain shows past the ribbon edge
      albedo = mix(beside, albedo, onSurf);
      rough = mix(float(0.93), rough, onSurf);
      h = mix(tNoise({ p: wp.mul(7), salt: 91 }).mul(0.008).mul(detail), h, onSurf);
      // general damp
      const wet = U.wetness.mul(onSurf.mul(0.7).add(0.3));
      albedo = albedo.mul(float(1).sub(wet.mul(0.35)));
      rough = rough.mul(float(1).sub(wet.mul(0.55)));
      emissive = emissive.add(skySheen(U.sky, NV, wet.mul(0.25)));
      if (on('snow')) {
        const cover = smoothstep(0.25, 0.55, U.snow.add(tFbm({ p: wp.mul(0.6), salt: 119 }).sub(0.5).mul(0.5)).sub(rutG.mul(0.75))).toVar();
        albedo = mix(albedo, mix(albedo.mul(0.6), vec3(0.42, 0.42, 0.41), 0.5), rutG.mul(U.snow).clamp(0, 1).mul(0.7));
        albedo = mix(albedo, vec3(0.9, 0.92, 0.96).mul(tNoise({ p: wp.mul(9), salt: 120 }).mul(0.08).add(0.94)), cover);
        rough = mix(rough, float(0.55), cover); h = mix(h, tNoise({ p: wp.mul(3), salt: 121 }).mul(0.01), cover);
      }
      if (on('motes')) {
        const mc = tCell({ p: wp.mul(20), salt: 122, jit: 1 }), pc = tCell({ p: wp.mul(5), salt: 123, jit: 1 });
        emissive = emissive.add(U.glowColour.mul(smoothstep(0.07, 0.02, mc.x).mul(select(mc.z.lessThan(U.motes.mul(0.3)), float(1), float(0))).mul(rutG.mul(0.6).add(0.4)).mul(2.2)));
        albedo = mix(albedo, vec3(0.98, 0.78, 0.88), smoothstep(0.11, 0.07, pc.x).mul(select(pc.z.lessThan(U.motes.mul(0.12)), float(1), float(0))));
      }
      return { albedo, rough, h, emissive };
    }, { name: 'lane', host: true });
    material.name = 'lane-' + kind;
    for (const m of group.children) m.material = material;
  }

  // ---- cattle grids: a pit with steel rails across the lane, concrete kerbs either side
  const extras = new THREE.Group(); extras.name = 'lane-extras';
  const steel = new THREE.MeshStandardNodeMaterial({ color: 0x4a4c4e, roughness: 0.45, metalness: 0.7 });
  const concrete = new THREE.MeshStandardNodeMaterial({ color: 0x8b8984, roughness: 0.9 });
  const pitMat = new THREE.MeshStandardNodeMaterial({ color: 0x15130f, roughness: 1, side: THREE.BackSide });
  const water = surfaceMaterial(() => {
    const wp = positionWorld.xz;
    const ripple = tNoise({ p: wp.mul(5), salt: 131 }).mul(0.002).add(tNoise({ p: wp.mul(1.3), salt: 132 }).mul(0.003));
    return { albedo: vec3(0.025, 0.04, 0.035), rough: float(0.06), h: ripple, emissive: skySheen(U.sky.mul(vec3(0.75, 0.85, 0.85)), NV, float(0.55)) };
  }, { name: 'ford' });
  function buildGrids() {
    for (const c of [...extras.children]) { extras.remove(c); c.geometry.dispose(); }
    for (const fs of fords) {
      const p = path.at(fs), S = sample(fs), g = new THREE.PlaneGeometry(60, 9); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, water); m.position.set(p.x, S.r + 0.3, p.z); m.rotation.y = Math.atan2(-p.tx, -p.tz); m.receiveShadow = true; m.name = 'ford';
      extras.add(m);
    }
    for (const gs of grids) {
      const p = path.at(gs), S = sample(gs), y = S.r + K.camber * 0.5, w = S.hw * 2 + 0.6, yaw = Math.atan2(p.tx, p.tz);
      const pit = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, 2.8), pitMat); pit.position.set(p.x, y - 0.35, p.z); pit.rotation.y = yaw;
      extras.add(pit);
      const rail = new THREE.CylinderGeometry(0.035, 0.035, w, 8); rail.rotateZ(Math.PI / 2);
      const rails = new THREE.InstancedMesh(rail, steel, 13);
      const m = new THREE.Matrix4(), e = new THREE.Euler(0, yaw, 0);
      for (let k = 0; k < 13; k++) { const o = (k - 6) * 0.21; m.makeRotationFromEuler(e).setPosition(p.x + p.tx * o, y + 0.0, p.z + p.tz * o); rails.setMatrixAt(k, m); }
      rails.castShadow = true; rails.receiveShadow = true; extras.add(rails);
      for (const side of [-1, 1]) {
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, 2.9), concrete);
        const o = side * (S.hw + 0.45); kerb.position.set(p.x + p.nx * o, y - 0.05, p.z + p.nz * o); kerb.rotation.y = yaw; kerb.castShadow = kerb.receiveShadow = true;
        extras.add(kerb);
      }
    }
  }

  buildProfile(); buildMaterial(); buildRibbon(); buildGrids();
  const root = new THREE.Group(); root.name = 'lane-root'; root.add(group, extras);

  return {
    group: root, path, kind, knobs: K, uniforms: U,
    heightAt, terrainHeightAt, sinkAt,
    // distance outside the lane's outer edge (surface + shoulder): < 0 on the lane, for verges and scattering
    edgeDistance(x, z, reach = 30) { const q = path.nearest(x, z, reach); if (!q || q.end) return Infinity; return Math.abs(q.d) - sample(q.s).hw - K.shoulder; },
    // cross-section facts at arc length s: { r (surface height), hw (half width) }
    profileAt: s => sample(s),
    outerEdge: () => K.shoulder + K.verge,
    // how clear the ground is for the carpets, 0 on the track and its shoulder, 1 from `fade` m beyond (the grass keeps off a path and thins at its edge);
    clearAt(x, z, fade = 0.9) { const e = this.edgeDistance(x, z, 12); if (!(e < fade)) return 1; const t = Math.max(0, (e + 0.05) / fade); return t * t * (3 - 2 * t); },
    soilNode: soilAt, edgeNode: edgeGround,
    // the host slot (HOST above): set { tint, wetness, snow, moss } over { s0, s1 } of arc length; later calls win
    setHost(v, where) {
      const r = { test: sRange(where), v }; hostRanges.push(r);
      for (const c of group.children) paintHost(c.geometry.attributes.host, i => c.geometry.attributes.lw.array[i * 4], [r]);
    },
    setAttributes(name, value, where) { this.setHost(asValues(name, value), where); },
    getHost: s => hostAt(hostRanges, s),
    hostAttributes: () => group.children.map(c => c.geometry.attributes.host),
    set(knobs = {}) {
      if (knobs.kind && knobs.kind !== kind) { kind = knobs.kind; K = knobValues(laneKnobs, kindDefaults[kind], knobs); setUniforms(U, laneKnobs, K); buildProfile(); buildMaterial(); buildRibbon(); buildGrids(); return true; }
      const prevK = { ...K };
      Object.assign(K, knobs); setUniforms(U, laneKnobs, knobs);
      const shape = SHAPE_KNOBS.some(k => k in knobs);
      if (shape) { buildProfile(); buildRibbon(); buildGrids(); }
      if ('gutter' in knobs || 'tracks' in knobs || ('meander' in knobs && (knobs.meander > 0) !== (prevK.meander > 0)) || FEATURES.some(f => f in knobs && (knobs[f] > 0) !== (prevK[f] > 0))) buildMaterial();
      return shape; // true: the ground changed, the host should rebuild its terrain heights
    },
    dispose() { for (const c of [...group.children, ...extras.children]) c.geometry.dispose(); material.dispose(); water.dispose(); steel.dispose(); concrete.dispose(); pitMat.dispose(); },
  };
}
