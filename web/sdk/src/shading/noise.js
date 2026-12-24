// The kit's noises. Every noise returns a DUAL: vec4(value, d value / d p), so a height built from them carries its own exact gradient and turns into a bump normal with no extra samples and no screen-space derivatives. distances in cell units). Solid (3D): no UVs, any mesh. const N = noiseKit(TSL); N.fractal(p, octaves, lacunarity, gain, mode, fw) mode 0 fbm (perlin = 1 octave), 1 turbulence, 2 ridged: one WGSL function for all three, so the type can be a uniform N.cells(p, jitter, mode, fw) Worley: mode 0 F1, 1 F2, 2 edges, 3 voronoi (the cell's own value, flat) N.bands(p, axis, wobble, fw) strata: a triangle wave along axis (p. axis), wobbled by an fbm; value 0..1 N.curl(p) a divergence-free flow (vec3) from three gradient noises: for warps, wind and flow, exact (no finite differences) N.gradient(p) the raw gradient noise, vec4(-0.8..0.8, gradient) fw (optional, default 0 = off): the pixel's footprint in the noise's own units. An octave whose detail is smaller than a pixel fades to its mean and the loop stops there, so far surfaces neither shimmer in motion nor pay for octaves no one can see. fw = 0 gives exactly the unfiltered noise. noiseKit(TSL, { periodic: true }): the same family with one more input, per (vec3: the period in lattice units along x and y), for baking a still stack into a tileable texture (tile.js, Substance style): the lattice wraps, the octaves are not rotated, and the lacunarity must be a whole number. Separate WGSL functions (suffix _p). Built from WGSL functions (setLayout): a material that uses ten noise layers holds each function once. Determinism: an integer hash (pcg3d, Jarzynski and Olano 2020) on the lattice, no sin() hashes, so the same WGSL and the same pattern on every GPU. Why not three's MaterialX noises (mx_noise_float, mx_fractal_noise_float, mx_worley_noise_*)? They return values only; an analytic bump needs the derivatives, and one family keeps a pattern the same whether a layer paints colour or bump. MaterialX stays the reference for the shapes (quintic fade, the worley jitter) and is still fine for value-only code outside the kit.
const cache = new WeakMap(), cacheP = new WeakMap();

export function noiseKit(TSL, o = {}) {
  const P = !!o.periodic, C = P ? cacheP : cache;
  let K = C.get(TSL); if (K) return K;
  const { Fn, float, vec3, vec4, uint, int, floor, dot, abs, sign, max, min, step, length, Loop, If, Break, mat3, transpose, mod, clamp, pow, mix } = TSL;
  const sfx = P ? '_p' : '', perIn = P ? [{ name: 'per', type: 'vec3' }] : [];
  /** a lattice point wrapped to the period (periodic kit only) */
  const wrap = (c, per) => (P ? vec3(c.x.sub(per.x.mul(floor(c.x.div(per.x)))), c.y.sub(per.y.mul(floor(c.y.div(per.y)))), c.z) : c);

  /** pcg3d: an integer lattice point (a vec3 of whole numbers) -> three uniform floats in [0, 1); one function for both kits (a WGSL name is defined once per shader) */
  const hash3 = P ? noiseKit(TSL).hash3 : Fn(([c]) => {
    const x = uint(int(c.x)).toVar(), y = uint(int(c.y)).toVar(), z = uint(int(c.z)).toVar(), A = uint(1664525), B = uint(1013904223), S = uint(16);
    x.assign(x.mul(A).add(B)); y.assign(y.mul(A).add(B)); z.assign(z.mul(A).add(B));
    x.addAssign(y.mul(z)); y.addAssign(z.mul(x)); z.addAssign(x.mul(y));
    x.bitXorAssign(x.shiftRight(S)); y.bitXorAssign(y.shiftRight(S)); z.bitXorAssign(z.shiftRight(S));
    x.addAssign(y.mul(z)); y.addAssign(z.mul(x)); z.addAssign(x.mul(y));
    return vec3(float(x), float(y), float(z)).mul(2.3283064365386963e-10);
  }).setLayout({ name: 'gl_hash3', type: 'vec3', inputs: [{ name: 'c', type: 'vec3' }] });

  /** gradient (Perlin) noise with its analytic derivative (the quintic fade, after Inigo Quilez): vec4(value about -0.8..0.8, gradient) */
  const gradient = Fn(([x, per]) => {
    const i = floor(x).toVar(), f = x.sub(i).toVar();
    const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar(), du = f.mul(f).mul(30).mul(f.mul(f.sub(2)).add(1)).toVar();
    const G = (a, b, c) => hash3(wrap(i.add(vec3(a, b, c)), per)).mul(2).sub(1).toVar();
    const ga = G(0, 0, 0), gb = G(1, 0, 0), gc = G(0, 1, 0), gd = G(1, 1, 0), ge = G(0, 0, 1), gf = G(1, 0, 1), gg = G(0, 1, 1), gh = G(1, 1, 1);
    const va = dot(ga, f).toVar(), vb = dot(gb, f.sub(vec3(1, 0, 0))).toVar(), vc = dot(gc, f.sub(vec3(0, 1, 0))).toVar(), vd = dot(gd, f.sub(vec3(1, 1, 0))).toVar();
    const ve = dot(ge, f.sub(vec3(0, 0, 1))).toVar(), vf = dot(gf, f.sub(vec3(1, 0, 1))).toVar(), vg = dot(gg, f.sub(vec3(0, 1, 1))).toVar(), vh = dot(gh, f.sub(vec3(1, 1, 1))).toVar();
    const k1 = vb.sub(va).toVar(), k2 = vc.sub(va).toVar(), k3 = ve.sub(va).toVar(), k4 = va.sub(vb).sub(vc).add(vd).toVar(), k5 = va.sub(vc).sub(ve).add(vg).toVar(), k6 = va.sub(vb).sub(ve).add(vf).toVar();
    const k7 = vb.add(vc).add(ve).add(vh).sub(va).sub(vd).sub(vf).sub(vg).toVar();
    const v = va.add(k1.mul(u.x)).add(k2.mul(u.y)).add(k3.mul(u.z)).add(k4.mul(u.x).mul(u.y)).add(k5.mul(u.y).mul(u.z)).add(k6.mul(u.z).mul(u.x)).add(k7.mul(u.x).mul(u.y).mul(u.z));
    const g = ga.add(gb.sub(ga).mul(u.x)).add(gc.sub(ga).mul(u.y)).add(ge.sub(ga).mul(u.z)).add(ga.sub(gb).sub(gc).add(gd).mul(u.x.mul(u.y))).add(ga.sub(gc).sub(ge).add(gg).mul(u.y.mul(u.z)))
      .add(ga.sub(gb).sub(ge).add(gf).mul(u.z.mul(u.x))).add(gb.add(gc).add(ge).add(gh).sub(ga).sub(gd).sub(gf).sub(gg).mul(u.x.mul(u.y).mul(u.z)))
      .add(du.mul(vec3(k1.add(k4.mul(u.y)).add(k6.mul(u.z)).add(k7.mul(u.y).mul(u.z)), k2.add(k5.mul(u.z)).add(k4.mul(u.x)).add(k7.mul(u.z).mul(u.x)), k3.add(k6.mul(u.x)).add(k5.mul(u.y)).add(k7.mul(u.x).mul(u.y)))));
    return vec4(v, g);
  }).setLayout({ name: 'gl_gnoise' + sfx, type: 'vec4', inputs: [{ name: 'x', type: 'vec3' }, ...perIn] });

  /*
 * fbm, turbulence and ridged in one function: a runtime loop with a constant bound, each octave rotated (no grid lines)
 * and offset; the gradient comes back through the transpose of the octave's frame. mode: 0 fbm, 1 turbulence, 2 ridged. Out: vec4(value 0..1, gradient).
 * fw: the pixel footprint in lattice units; an octave fades to its mean between a footprint of 1/4 and 1/2 of its cell, and the loop stops; the octaves left count at their mean.
 */
  const fractal = Fn(([p, oct, lac, gain, mode, fw, per]) => {
    const acc = vec4(0).toVar(), amp = float(1).toVar(), fr = float(1).toVar(), norm = float(0).toVar(), cnt = float(0).toVar(), M = mat3(1, 0, 0, 0, 1, 0, 0, 0, 1).toVar();
    const R = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
    const m1 = step(0.5, mode).sub(step(1.5, mode)).toVar(), m2 = step(1.5, mode).toVar(), m0 = float(1).sub(m1).sub(m2).toVar(), mean = m0.mul(0.5).add(m1.mul(0.3)).add(m2.mul(0.55)).toVar();
    Loop(8, ({ i }) => {
      If(float(i).greaterThan(oct.sub(0.5)), () => { Break(); });
      const fade = clamp(float(2).sub(fw.mul(fr).mul(4)), 0, 1).toVar();
      If(fade.lessThanEqual(0), () => { Break(); });
      const fi = float(i), q = P ? p.mul(fr) : M.mul(p).mul(fr), n = gradient(q.add(vec3(fi.mul(17.13), fi.mul(-9.71), fi.mul(5.37))), ...(P ? [per.mul(fr)] : [])).toVar();
      const a = abs(n.x).mul(1.25).toVar(), s = sign(n.x).mul(1.25), r = float(1).sub(a).toVar();
      const term = vec4(n.x.mul(0.63).add(0.5), n.yzw.mul(0.63)).mul(m0).add(vec4(a, n.yzw.mul(s)).mul(m1)).add(vec4(r.mul(r), n.yzw.mul(s).mul(r).mul(-2)).mul(m2)).toVar();
      const t2 = vec4(mix(mean, term.x, fade), term.yzw.mul(fade));
      acc.addAssign(vec4(t2.x, (P ? t2.yzw : transpose(M).mul(t2.yzw)).mul(fr)).mul(amp));
      norm.addAssign(amp); amp.mulAssign(gain); fr.mulAssign(lac); cnt.addAssign(1); if (!P) M.assign(R.mul(M));
    });
    // the octaves cut by the footprint count at their mean, so the value keeps its level at any distance (0 when nothing was cut)
    const left = max(oct.sub(cnt), 0), rest = mix(amp.mul(float(1).sub(pow(max(gain, 1e-4), left))).div(max(float(1).sub(gain), 1e-4)), amp.mul(left), step(0.999, gain));
    return vec4(acc.x.add(mean.mul(rest)), acc.yzw).div(max(norm.add(rest), 1e-4));
  }).setLayout({ name: 'gl_fractal' + sfx, type: 'vec4', inputs: [{ name: 'p', type: 'vec3' }, { name: 'oct', type: 'float' }, { name: 'lac', type: 'float' }, { name: 'gain', type: 'float' }, { name: 'mode', type: 'float' }, { name: 'fw', type: 'float' }, ...perIn] });

  /** Worley cells over the 27 neighbours: mode 0 F1, 1 F2, 2 edges F2 - F1 (0 on a border), 3 voronoi (each cell its own value 0..1, gradient 0). Gradients are exact: -r / |r|.
   *  fw: the pixel footprint in cell units; cells fade to their mean between 2.5 and 1.25 pixels across (the 27-cell search is skipped when nothing is left to see). */
  const cells = Fn(([p, jitter, mode, fw, per]) => {
    const ic = floor(p).toVar(), fp = p.sub(ic).toVar(), d1 = float(9).toVar(), d2 = float(9).toVar(), r1 = vec3(0).toVar(), r2 = vec3(0).toVar(), c1 = vec3(0).toVar();
    const fade = clamp(float(2).sub(fw.mul(2.5)), 0, 1).toVar();
    If(fade.greaterThan(0), () => {
      Loop(27, ({ i }) => {
        const fi = float(i), o = vec3(mod(fi, 3).sub(1), mod(floor(fi.div(3)), 3).sub(1), floor(fi.div(9)).sub(1)).toVar();
        const r = o.add(hash3(wrap(ic.add(o), per)).sub(0.5).mul(jitter).add(0.5)).sub(fp).toVar(), d = length(r).toVar();
        If(d.lessThan(d1), () => { d2.assign(d1); r2.assign(r1); d1.assign(d); r1.assign(r); c1.assign(o); }).ElseIf(d.lessThan(d2), () => { d2.assign(d); r2.assign(r); });
      });
    });
    const g1 = r1.negate().div(max(d1, 1e-5)), g2 = r2.negate().div(max(d2, 1e-5)), id = hash3(wrap(ic.add(c1), per)).x;
    const m1 = step(0.5, mode).sub(step(1.5, mode)), m2 = step(1.5, mode).sub(step(2.5, mode)), m3 = step(2.5, mode), m0 = float(1).sub(m1).sub(m2).sub(m3);
    const v = d1.mul(m0).add(d2.mul(m1)).add(d2.sub(d1).mul(m2)).add(id.mul(m3)), mean = m0.mul(0.55).add(m1.mul(0.85)).add(m2.mul(0.3)).add(m3.mul(0.5));
    return vec4(mix(mean, v, fade), g1.mul(m0).add(g2.mul(m1)).add(g2.sub(g1).mul(m2)).mul(fade));
  }).setLayout({ name: 'gl_cells' + sfx, type: 'vec4', inputs: [{ name: 'p', type: 'vec3' }, { name: 'jitter', type: 'float' }, { name: 'mode', type: 'float' }, { name: 'fw', type: 'float' }, ...perIn] });

  /** strata: a triangle wave along an axis (beds), wobbled by a 3-octave fbm of the same point. value 0..1 (0 and 1 the two faces of a bed), exact gradient.
   *  fw: the pixel footprint in noise units; beds thinner than two pixels fade to their mean (0.5). Not in the periodic kit (strata stay live: they follow the world's up). */
  const bands = P ? null : Fn(([p, axis, wobble, fw]) => {
    const w = fractal(p.mul(0.37), float(3), float(2.1), float(0.5), float(0), fw.mul(0.37)).toVar(), t = dot(p, axis).add(w.x.sub(0.5).mul(wobble)).toVar();
    const fr = t.sub(floor(t)), s = step(0.5, fr).mul(-2).add(1), v = float(1).sub(abs(fr.mul(2).sub(1))), fade = clamp(float(2).sub(fw.mul(length(axis)).mul(4)), 0, 1).toVar();
    return vec4(mix(float(0.5), v, fade), axis.add(w.yzw.mul(0.37).mul(wobble)).mul(s).mul(2).mul(fade));
  }).setLayout({ name: 'gl_bands', type: 'vec4', inputs: [{ name: 'p', type: 'vec3' }, { name: 'axis', type: 'vec3' }, { name: 'wobble', type: 'float' }, { name: 'fw', type: 'float' }] });

  /** curl of three gradient noises (a vector potential): divergence-free, from the exact gradients */
  const curl = Fn(([p, per]) => {
    const g = (x) => gradient(x, ...(P ? [per] : [])).toVar(), a = g(p), b = g(p.add(vec3(31.4, -17.7, 9.2))), c = g(p.add(vec3(-5.3, 43.1, -27.9)));
    return vec3(c.z.sub(b.w), a.w.sub(c.y), b.y.sub(a.z));
  }).setLayout({ name: 'gl_curl' + sfx, type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }, ...perIn] });

  void min;
  // fw (and per, periodic) are optional at the call: older callers pass five arguments
  const z = float(0), pr = (per) => (P ? [per ?? vec3(1)] : []);
  K = {
    hash3, periodic: P,
    gradient: (p, per) => gradient(p, ...pr(per)),
    fractal: (p, oct, lac, gain, mode, fw = z, per) => fractal(p, oct, lac, gain, mode, fw, ...pr(per)),
    cells: (p, jitter, mode, fw = z, per) => cells(p, jitter, mode, fw, ...pr(per)),
    bands: bands ? (p, axis, wobble, fw = z) => bands(p, axis, wobble, fw) : null,
    curl: (p, per) => curl(p, ...pr(per)),
    FRACTAL: { fbm: 0, perlin: 0, turbulence: 1, ridged: 2 }, CELLS: { f1: 0, f2: 1, edge: 2, edges: 2, id: 3, voronoi: 3 },
  };
  C.set(TSL, K);
  return K;
}
