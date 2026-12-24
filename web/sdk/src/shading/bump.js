// A height turned into a normal. Two ways in: analytic the height is a dual, vec4(h, dh/dp), built from the kit's noises: normal(n, g) tilts n against the gradient's part along the surface. No extra samples, no screen derivatives, no shimmer at grazing angles, and it works in compute and in a bake. fallback ssGradient(h, p, n): the same surface gradient from the pixel derivatives of any height (Mikkelsen 2010), for heights the kit did not build (a texture, an attribute). Both give the gradient in the space of p and n; the tilt is bounded.
const cache = new WeakMap();

export function bumpKit(TSL) {
  let K = cache.get(TSL); if (K) return K;
  const { dot, cross, normalize, length, max, min, abs, sign, float, dFdx, dFdy } = TSL;
  /** the part of a gradient that lies along the surface */
  const surface = (g, n) => g.sub(n.mul(dot(n, g)));
  /** the surface gradient of any height from its pixel derivatives (fragment stage only) */
  const ssGradient = (h, p, n) => {
    const dpx = dFdx(p), dpy = dFdy(p), r1 = cross(dpy, n), r2 = cross(n, dpx), det = dot(dpx, r1);
    return r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det)).div(max(abs(det), 1e-12));
  };
  /** n tilted by a height's gradient g (in the space of n), times k; the tilt is held under `limit` (0.9 is about 42 degrees) */
  const normal = (n, g, k = 1, limit = 0.9) => {
    const s = surface(g, n).mul(k).toVar(), l = length(s);
    return normalize(n.sub(s.mul(min(float(1), float(limit).div(max(l, 1e-6))))));
  };
  K = { surface, ssGradient, normal };
  cache.set(TSL, K);
  return K;
}
