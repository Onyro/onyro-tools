// History hygiene: one NaN or infinity in a temporal history spread to 169 pixels in 12 frames. Every history read goes through these: a value that is not finite (or is past half-float range, 65504) reads as 0 (fin) or as the current sample (heal), so one bad sample never feeds back. WGSL: the float's exponent bits all set is NaN or infinity, tested on the bits (not x != x, which a compiler may assume away); arithmetic masks, no branches.
export const FIN_WGSL = /* wgsl */ `
fn finBad3(x: vec3f) -> bool { return any(((bitcast<vec3u>(x) >> vec3u(23u)) & vec3u(255u)) == vec3u(255u)); }
fn finBad4(x: vec4f) -> bool { return any(((bitcast<vec4u>(x) >> vec4u(23u)) & vec4u(255u)) == vec4u(255u)); }
fn fin3(x: vec3f) -> vec3f { return select(clamp(x, vec3f(-65504.0), vec3f(65504.0)), vec3f(0.0), finBad3(x)); }
fn fin4(x: vec4f) -> vec4f { return select(clamp(x, vec4f(-65504.0), vec4f(65504.0)), vec4f(0.0), finBad4(x)); }
fn rej3(x: vec3f) -> vec3f { return select(x, vec3f(0.0), finBad3(x)); }
fn rej4(x: vec4f) -> vec4f { return select(x, vec4f(0.0), finBad4(x)); }
fn finF(x: f32) -> f32 { return select(clamp(x, -65504.0, 65504.0), 0.0, ((bitcast<u32>(x) >> 23u) & 255u) == 255u); }
`;
/** the same in plain JS, for the unit test */
export const isFiniteBits = (x) => { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, x); return ((b.getUint32(0) >>> 23) & 255) !== 255; };
export const finJS = (x) => (isFiniteBits(x) ? Math.max(-65504, Math.min(65504, x)) : 0);
/** TSL: a float, vec3 or vec4 node with every non-finite or out-of-range component 0 (NaN fails the comparison, so it takes the else: an arithmetic mask) */
export function finNode(TSL, v, n = 3) {
  const { select, float, vec3, vec4 } = TSL, ok = (c) => c.abs().lessThan(65504);
  if (n === 1) return select(ok(v), v, float(0));
  if (n === 3) return vec3(select(ok(v.x), v.x, float(0)), select(ok(v.y), v.y, float(0)), select(ok(v.z), v.z, float(0)));
  return vec4(select(ok(v.x), v.x, float(0)), select(ok(v.y), v.y, float(0)), select(ok(v.z), v.z, float(0)), select(ok(v.w), v.w, float(0)));
}
