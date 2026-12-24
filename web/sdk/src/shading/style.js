// Style layers. The Look's styles (toon ink, hatching, watercolour, clay) live as screen passes; here they are a layer on one material, so a style can belong to one object or one material, and an effector or attribute can mix it in ('@attr.lens' as a mask). A style layer reshapes the material's lit result (three's `output`, read by material.outputNode), so it answers the scene's real lights: toon the light the surface receives (lit / albedo) cut into bands, an ink line where the surface turns away hatch pencil hatching: up to four crossed layers of strokes as the tone darkens, strokes laid in the plane the normal faces watercolour soft washes in a few tones, edges darkened where the surface turns away, paper grain and granulation in the dark clay plasticine's soft matte: the shadows lifted, the light rolled off softly (pair it with roughness 1 and a fingerprint bump) Each: (lit vec4, ctx { albedo, p, n (stack space), nv (view normal), v (view direction) }, params) -> vec4. Parameters are uniforms (the stack makes them).
import { noiseKit } from './noise.js';
const cache = new WeakMap();

export const STYLES = ['toon', 'hatch', 'watercolour', 'clay'];

export function styleKit(TSL) {
  let K = cache.get(TSL); if (K) return K;
  const { float, vec2, vec3, vec4, mix, dot, max, min, floor, fract, abs, clamp, step, pow, length, fwidth, screenCoordinate } = TSL, N = noiseKit(TSL);
  const lum = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722));
  const sstep = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  /** how much light the surface receives: the lit colour against its own albedo (1 is fully lit; above 1 a highlight) */
  const received = (lit, albedo) => lum(lit.rgb).div(max(lum(albedo), 1e-3));
  const facing = (c) => abs(dot(c.nv, c.v));
  const toon = (lit, c, P) => {
    const s = received(lit, c.albedo).mul(P.bands), b = floor(s).add(sstep(float(0.5).sub(P.soft), float(0.5).add(P.soft), fract(s))).div(P.bands);
    const ink = sstep(float(1).sub(P.ink.mul(0.3)), float(1).sub(P.ink.mul(0.22)), float(1).sub(facing(c)));
    return vec4(c.albedo.mul(min(b, 1.25)).mul(float(1).sub(ink.mul(0.85))), lit.a);
  };
  const hatch = (lit, c, P) => {
    const tone = pow(clamp(lum(lit.rgb).mul(P.exposure), 0, 1), float(0.4545)).toVar(), w = abs(c.n);
    const mx = step(w.y, w.x).mul(step(w.z, w.x)), my = step(w.x, w.y).mul(step(w.z, w.y)).mul(float(1).sub(mx)), mz = float(1).sub(mx).sub(my);
    const uv = vec2(c.p.y, c.p.z).mul(mx).add(vec2(c.p.z, c.p.x).mul(my)).add(vec2(c.p.x, c.p.y).mul(mz)).mul(P.scale).toVar();
    const wob = N.fractal(vec3(uv.mul(0.05), 3.1), float(2), float(2), float(0.5), float(0)).x.sub(0.5).mul(0.6);
    // a stroke layer: lines across dir, wider as the tone falls under t; anti-aliased by the line coordinate's own pixel footprint, and faded to its mean cover where strokes get finer than a pixel
    const layer = (dir, t) => {
      const u = dot(uv, vec2(...dir)).add(wob), fw = max(fwidth(u), 1e-4), d = abs(fract(u).sub(0.5)).mul(2), width = clamp(float(t).sub(tone).div(t), 0, 1).mul(0.42), aa = fw.mul(2).add(0.02);
      return mix(float(1).sub(sstep(width, width.add(aa), d)).mul(step(tone, float(t))), width, clamp(fw.mul(2).sub(0.5), 0, 1));
    };
    const ink = max(max(layer([0.7071, 0.7071], 0.9), layer([0.7071, -0.7071], 0.66)), max(layer([1, 0], 0.42), layer([0, 1], 0.2)));
    return vec4(mix(P.paper.mul(mix(vec3(1), c.albedo.div(max(lum(c.albedo), 0.02)).mul(0.5), 0.15)), P.inkColor, ink), lit.a);
  };
  const watercolour = (lit, c, P) => {
    const s = received(lit, c.albedo).mul(3), soft = floor(s).add(sstep(0.3, 0.7, fract(s))).div(3), wash = c.albedo.mul(mix(float(0.55), float(1.15), clamp(soft, 0, 1.2)));
    const sc = vec3(screenCoordinate.xy.mul(0.0035), 7.7), grain = N.fractal(sc.mul(P.grainScale), float(3), float(2.2), float(0.55), float(0)).x, gran = N.fractal(c.p.mul(9), float(2), float(2), float(0.5), float(0)).x;
    const edge = sstep(0.5, 0.95, float(1).sub(facing(c))).mul(P.edge), dark = float(1).sub(clamp(soft, 0, 1));
    const pig = wash.mul(float(1).sub(edge.mul(0.55))).mul(float(1).sub(gran.sub(0.5).mul(dark).mul(0.5))), paperK = float(1).sub(grain.sub(0.5).mul(P.grain).mul(0.35));
    return vec4(mix(P.paper, pig, clamp(float(0.88).add(edge.mul(0.12)), 0, 1)).mul(paperK), lit.a);
  };
  const clay = (lit, c, P) => {
    const s = received(lit, c.albedo), desat = mix(vec3(lum(c.albedo)), c.albedo, 0.85), lifted = desat.mul(float(0.36).add(sstep(0, 1.3, s).mul(0.74)));
    return vec4(mix(lit.rgb, lifted, P.soft), lit.a);
  };
  void length;
  K = { toon, hatch, watercolour, clay, received, lum, STYLES };
  cache.set(TSL, K);
  return K;
}
