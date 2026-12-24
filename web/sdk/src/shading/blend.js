// Blend modes, the Redshift and Photoshop set: add, subtract, multiply, screen, overlay, min, max, difference, and mix (b over a). Each has two forms: blend(mode, a, b, w) colours (vec3) or values (float): a with b blended over it at weight w (0..1; a mask, an amount) blendD(mode, a, b, w) heights as duals, vec4(value, gradient): the same modes with the product rule, so a bump stays exact through every blend (the mask w counts as locally flat) Arithmetic only.
const cache = new WeakMap();
export const BLENDS = ['mix', 'add', 'subtract', 'multiply', 'screen', 'overlay', 'min', 'max', 'difference'];

export function blendKit(TSL) {
  let K = cache.get(TSL); if (K) return K;
  const { float, vec4, mix, step, abs, min, max, sign } = TSL, one = float(1);
  const OPS = {
    mix: (a, b) => b,
    add: (a, b) => a.add(b),
    subtract: (a, b) => a.sub(b),
    multiply: (a, b) => a.mul(b),
    screen: (a, b) => one.sub(one.sub(a).mul(one.sub(b))),
    overlay: (a, b) => mix(a.mul(b).mul(2), one.sub(one.sub(a).mul(one.sub(b)).mul(2)), step(0.5, a)),
    min: (a, b) => min(a, b),
    max: (a, b) => max(a, b),
    difference: (a, b) => abs(a.sub(b)),
  };
  const mulD = (a, b) => vec4(a.x.mul(b.x), a.yzw.mul(b.x).add(b.yzw.mul(a.x)));
  const OPSD = {
    mix: (a, b) => b,
    add: (a, b) => a.add(b),
    subtract: (a, b) => a.sub(b),
    multiply: mulD,
    screen: (a, b) => vec4(a.x.add(b.x).sub(a.x.mul(b.x)), a.yzw.mul(one.sub(b.x)).add(b.yzw.mul(one.sub(a.x)))),
    overlay: (a, b) => mix(mulD(a, b).mul(2), vec4(one.sub(one.sub(a.x).mul(one.sub(b.x)).mul(2)), a.yzw.mul(one.sub(b.x)).add(b.yzw.mul(one.sub(a.x))).mul(2)), step(0.5, a.x)),
    min: (a, b) => mix(b, a, step(a.x, b.x)),
    max: (a, b) => mix(a, b, step(a.x, b.x)),
    difference: (a, b) => a.sub(b).mul(sign(a.x.sub(b.x))),
  };
  const pick = (T, mode) => { const f = T[mode ?? 'mix']; if (!f) throw new Error('shading: no blend mode ' + mode + ' (' + BLENDS.join(', ') + ')'); return f; };
  const blend = (mode, a, b, w = 1) => { const r = pick(OPS, mode)(a, b); return w === 1 ? r : mix(a, r, w); };
  const blendD = (mode, a, b, w = 1) => { const r = pick(OPSD, mode)(a, b); return w === 1 ? r : mix(a, r, w); };
  K = { blend, blendD, OPS, OPSD, BLENDS };
  cache.set(TSL, K);
  return K;
}
