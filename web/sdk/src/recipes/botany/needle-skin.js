// needle-skin.js: THE NEEDLES OF A CONIFER, cut out of its cords. @part job: a spruce cord's one wide triangle drawn as a brown twig with rows of green needles, the gaps between them open A conifer's crown has some 200,000 triangles and a real spruce millions of needles, so a cord is one triangle, widened to its needles' reach, and this cuts the needles out of it: two rows a side, each needle its own length and shade. Before two needles share a pixel the gaps close into one softer strip that covers the same share, so nothing glitters far away. Its own material (trees.js crownNeedle), for the crown forms that say cut: 'needles'; no other tree's shader changes. The material declares userData.meshletCut (speed/meshlet-rules.js), or no meshlet route takes it.
export const NEEDLES = { G: 1.75, n: 15, sl: 0.13, w: 0.23, far: 0.5, twig: 0.09, shut: [0.3, 0.6], bark: [0.15, 0.085, 0.045], lift: 1.12, green: [0.96, 1.05, 0.94] };
export function needleSkin(TSL, o, N = NEEDLES) {
  const { Fn, If, abs, clamp, dFdx, dFdy, float, floor, fract, length, max, min, mix, select, sin, smoothstep, vec2, vec3 } = TSL, u = float(o.u), v = float(o.v).toVar('nsV'), rnd = float(o.rnd).toVar('nsR'), fv = length(vec2(dFdx(v), dFdy(v))).mul(N.n).toVar('nsF');
  const S = Fn(() => {
    const x = abs(u).mul(N.G).toVar(), sd = select(u.lessThan(0), float(0), float(1)).toVar(), b = smoothstep(N.shut[0], N.shut[1], fv).toVar(), h = (a, c) => fract(sin(a.mul(127.1).add(c.mul(311.7))).mul(43758.5453)), best = float(-1).toVar(), tone = float(1).toVar();
    const row = (sl, len, at, dim) => { const k = v.sub(x.mul(sl)).mul(N.n).add(sd.mul(0.5)).add(at).add(rnd.mul(7)).toVar(), i = floor(k).toVar(), q = h(i, sd.mul(3).add(at * 9).add(rnd.mul(50))), L = q.mul(0.3).add(0.78).mul(len), f = k.sub(i).sub(0.5).add(h(i, sd.add(9).add(rnd)).sub(0.5).mul(0.24)).toVar(), d = clamp(L.sub(x).mul(5), 0, 1).mul(N.w).sub(abs(f)).toVar();
      If(d.greaterThan(best), () => { best.assign(d); tone.assign(h(i, sd.add(5).add(rnd.mul(3))).mul(0.56).add(0.72).mul(f.mul(0.5 / N.w).add(1)).mul(dim)); }); };
    row(N.sl, 1, 0, 1); row(N.sl * 1.9, 0.62, 0.37, 0.75);
    /* the twig only where it shows: thin toward its tip, gone once the gaps close */
    const tw = select(x.lessThan(float(N.twig).mul(v.mul(-1).add(1.3))), b.oneMinus(), float(0)).toVar(), cover = mix(best, float(N.far).sub(x).mul(0.5), b);
    return vec3(select(tw.greaterThan(0.01), float(1), cover), mix(tone, float(0.92), b), tw);
  })().toVar('nsS');
  return { keep: S.x.greaterThan(0), tone: S.y, twig: S.z };
}
/** the cord's colour with its needles: a little greener and brighter than a leaf's (a needle's gloss is lost in a strip), the twig bark-brown */
export const needleColour = (TSL, col, s, N = NEEDLES) => TSL.mix(col.mul(TSL.vec3(...N.green)).mul(s.tone.mul(N.lift)), TSL.vec3(...N.bark), s.twig);
