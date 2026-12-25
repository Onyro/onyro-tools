// The hashed value noise and the two-closest-cells vein network of hand-written GLSL skins, as three small WGSL functions so a ported skin can call them many times without growing its shader. They differ from noise.js on purpose: noise.js returns duals (value and gradient) for analytic bumps; these return the plain value the GLSL read, so a line-by-line port keeps its look exactly. Values 0..1. const V = valueNoiseKit(TSL); V.hash(p) vec3 -> float 0..1 (Hoskins' hash without sine: fract(p *.1031)...) V.noise(p) vec3 -> float 0..1, trilinear value noise with a smoothstep fade V.network(p, width, aa) vec2 -> float 0..1, connected tapered veins where the two closest jittered cells meet; aa is the caller's footprint (min(.18, length(fwidth(p)) *.38)), taken in uniform control flow, because WGSL forbids derivatives inside a branch
const kits = new WeakMap();

export function valueNoiseKit(TSL) {
  if (kits.has(TSL)) return kits.get(TSL);
  const { Fn, Loop, float, vec2, vec3, fract, floor, dot, mix, min, max, sqrt, smoothstep } = TSL;
  const hash = Fn(([p0]) => {
    const p = fract(p0.mul(0.1031)).toVar();
    p.addAssign(dot(p, p.yzx.add(33.33)));
    return fract(p.x.add(p.y).mul(p.z));
  }).setLayout({ name: 'vn_hash', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
  const noise = Fn(([p]) => {
    const i = floor(p).toVar(), f0 = fract(p), f = f0.mul(f0).mul(f0.mul(-2).add(3)).toVar();
    const h = (x, y, z) => hash(i.add(vec3(x, y, z)));
    return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), f.x), mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y), mix(mix(h(0, 0, 1), h(1, 0, 1), f.x), mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y), f.z);
  }).setLayout({ name: 'vn_noise', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
  const network = Fn(([p, width, aa]) => {
    const cell = floor(p).toVar(), f = fract(p).toVar(), a = float(4).toVar(), b = float(4).toVar();
    Loop({ start: -1, end: 1, condition: '<=', name: 'x' }, { start: -1, end: 1, condition: '<=', name: 'y' }, ({ x, y }) => {
      const o = vec2(float(x), float(y)), c = cell.add(o), delta = o.add(0.12).add(vec2(hash(vec3(c, 1)), hash(vec3(c, 5))).mul(0.76)).sub(f), d = dot(delta, delta).toVar();
      b.assign(min(b, max(a, d))); a.assign(min(a, d));
    });
    const gap = sqrt(b).sub(sqrt(a));
    return float(1).sub(smoothstep(width.mul(0.32), width.add(aa), gap)).mul(float(1).sub(smoothstep(0.06, 0.18, aa)));
  }).setLayout({ name: 'vn_network', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'width', type: 'float' }, { name: 'aa', type: 'float' }] });
  const kit = { hash, noise, network };
  kits.set(TSL, kit);
  return kit;
}
