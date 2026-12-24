// Remaps: every one works on a dual, vec4(value, gradient), and carries the chain rule, so a remapped height still bumps exactly. levels(d, lo, hi, gamma, outLo, outHi) in-range to out-range with a gamma (Photoshop's Levels; Redshift's Color Correct) threshold(d, t, soft) a smooth step centred on t, soft either side invert(d) 1 - d affine(d, mul, add) d * mul + add ramp(x, stops) a value or colour ramp: stops [[at, value],...] (value a float or a vec3 node), linear between stops, held beyond the ends rampD(d, stops) the same for a float ramp on a dual (its slope is the segment's)
const cache = new WeakMap();

export function remapKit(TSL) {
  let K = cache.get(TSL); if (K) return K;
  const { float, vec4, clamp, max, pow, step } = TSL;
  const levels = (d, lo, hi, gamma = 1, outLo = 0, outHi = 1) => {
    const span = max(float(hi).sub(lo), 1e-5), t = clamp(d.x.sub(lo).div(span), 0, 1), tg = max(t, 1e-3), g = float(gamma), o0 = float(outLo), os = float(outHi).sub(o0);
    const inside = step(float(lo), d.x).mul(step(d.x, float(hi)));
    return vec4(o0.add(os.mul(pow(tg, g))), d.yzw.mul(os.mul(g).mul(pow(tg, g.sub(1))).div(span).mul(inside)));
  };
  const threshold = (d, t, soft = 0.05) => {
    const s = max(float(soft), 1e-4), a = float(t).sub(s), u = clamp(d.x.sub(a).div(s.mul(2)), 0, 1);
    return vec4(u.mul(u).mul(float(3).sub(u.mul(2))), d.yzw.mul(u.mul(float(1).sub(u)).mul(6).div(s.mul(2))));
  };
  const invert = (d) => vec4(float(1).sub(d.x), d.yzw.negate());
  const affine = (d, mul = 1, add = 0) => vec4(d.x.mul(mul).add(add), d.yzw.mul(mul));
  const ramp = (x, stops) => {
    let r = stops[0][1];
    for (let i = 0; i + 1 < stops.length; i++) { const [a0, v0] = stops[i], [a1, v1] = stops[i + 1]; r = r.add(v1.sub(v0).mul(clamp(x.sub(a0).div(max(float(a1).sub(a0), 1e-5)), 0, 1))); }
    return r;
  };
  const rampD = (d, stops) => {
    let r = float(stops[0][1]), s = float(0);
    for (let i = 0; i + 1 < stops.length; i++) { const [a0, v0] = stops[i], [a1, v1] = stops[i + 1], span = max(float(a1).sub(a0), 1e-5), dv = float(v1).sub(v0);
      r = r.add(dv.mul(clamp(d.x.sub(a0).div(span), 0, 1))); s = s.add(dv.div(span).mul(step(float(a0), d.x)).mul(step(d.x, float(a1)))); }
    return vec4(r, d.yzw.mul(s));
  };
  K = { levels, threshold, invert, affine, ramp, rampD };
  cache.set(TSL, K);
  return K;
}
