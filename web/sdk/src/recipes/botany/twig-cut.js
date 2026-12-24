// twig-cut.js: A TWIG OF FLOWERS OR OF NEEDLES, cut out of one bent card. @part job: cherry flowers, pine tufts and spruce sprays at their real size, cut by numbers out of a card of two triangles, no picture leaf-spray.js does this for an oak's leaves; here are the two other things a twig carries. Seen from a few metres the older crowns read as torn paper: flakes and long triangles, because triangles cannot pay for flowers of 4 cm or needles of 1 mm. Their size never changes: a crown's further levels grow each card, and a grown card holds more twigs. When a needle is finer than a pixel its tuft closes to one soft shape of the same cover, so nothing glitters. twigCut(TSL, THREE, { u (-1..1 across the card), v (0..1 along), rnd, metres (its length), stage }, TWIGS[name]) -> { keep (bool), tone, heart, wood, bud, lean (vec2) } A new tree is a row. size the twig's length in metres, asp its half width over length, fill the share of the card it covers, far the closed shape's half width and height; flower: n flowers along the twig if they stood in a row, r a flower's radius in that spacing, keep the share of places that carry one, buds tuft: at [foot x, foot y, turn, needle length] in twig lengths, m needles in half a turn, w a needle's half width, spread how far round they stand, long how much further forward comb: at [foot x, foot y, turn, length] of each cord, nl a needle's length, nd needles a twig length, w the share of the pitch a needle fills
export const TWIGS = {
  cherry: { kind: 'flower', size: 0.25, asp: 0.46, n: 8.4, r: 0.76, keep: 0.97, bud: 0.07, stem: 0.8, fill: 0.48 },
  shidare: { kind: 'flower', size: 0.21, asp: 0.46, n: 8, r: 0.76, keep: 0.95, bud: 0.1, stem: 0.8, fill: 0.46 },
  scots: { kind: 'tuft', brush: { n: 7, foot: 0.12, half: 0.5, w: 0.5 }, size: 0.3, asp: 0.46, m: 17, w: 0.0052, spread: 2.1, long: 0.8, stem: 0.7, fill: 0.3, tint: [1.0, 0.86, 1.12], at: [[0, 0.16, -1.15, 0.2], [0, 0.2, 1.1, 0.19], [-0.17, 0.44, -0.75, 0.2], [0.17, 0.42, 0.8, 0.2], [-0.1, 0.66, -0.3, 0.2], [0.13, 0.65, 0.4, 0.19], [0.01, 0.74, 0, 0.2]] },
  aleppo: { kind: 'tuft', brush: { n: 7, foot: 0.12, half: 0.42, w: 0.48 }, size: 0.32, asp: 0.46, m: 13, w: 0.0042, spread: 1.75, long: 0.72, stem: 0.62, fill: 0.25, tint: [1.12, 1.08, 0.9], at: [[0, 0.14, -1.0, 0.27], [0, 0.2, 1.05, 0.26], [-0.13, 0.4, -0.6, 0.27], [0.14, 0.42, 0.65, 0.27], [-0.02, 0.6, -0.08, 0.27]] },
  spruce: { kind: 'comb', brush: { n: 5, foot: 0.05, half: 0.42, w: 0.5 }, size: 0.42, asp: 0.46, nl: 0.058, nd: 46, w: 0.3, slope: 0.75, stem: 0.8, fill: 0.25, tint: [1.4, 1.25, 1.1], at: [[0, 0.03, 0, 0.9], [0, 0.1, -1.0, 0.44], [0, 0.17, 1.0, 0.44], [0, 0.29, -0.92, 0.4], [0, 0.36, 0.92, 0.38], [0, 0.48, -0.82, 0.32], [0, 0.55, 0.8, 0.3], [0, 0.68, -0.7, 0.2], [0, 0.73, 0.7, 0.18]] },
};
/* the most tufts or cords a twig may have: twigCut cuts the list here and holds its loop to the same number, so the loop can never run past the list (the merge's GPU bounds gate) */
const CORDS = 12;
export function twigCut(TSL, THREE, o, R) {
  const { Fn, If, Loop, float, int, vec2, vec3, vec4, mat3, abs, atan, clamp, cos, dFdx, dFdy, dot, floor, fract, length, max, min, mix, select, sin, smoothstep, sqrt, step } = TSL;
  const u = float(o.u), v = float(o.v), rnd = float(o.rnd).toVar('twR'), stage = float(o.stage ?? 1);
  /* outside every branch: the derivatives (flowers by a pixel's area on the card: by its longest side a card seen edge on closed to one long streak a few metres away), and whether this is a shadow's (parallel) camera, which takes the closed shape and runs no loop */
  const k = clamp(floor(float(o.metres).div(R.size).add(0.8)), 1, 5).toVar('twK'), dx = vec2(dFdx(u).mul(R.asp), dFdx(v)).mul(k), dy = vec2(dFdy(u).mul(R.asp), dFdy(v)).mul(k), flat = TSL.cameraProjectionMatrix.element(3).element(3).toVar('twFlat'), wide = max(dot(dx, dx), dot(dy, dy)), fp = sqrt(R.kind === 'flower' ? max(abs(dx.x.mul(dy.y).sub(dx.y.mul(dy.x))), wide.mul(0.08)) : wide).toVar('twF');
  const S = Fn(() => {
    const q = vec2(u.mul(0.5).add(0.5), v).mul(k).toVar('twQ'), ci = clamp(floor(q), vec2(0), vec2(k.sub(1))).toVar('twC'), f = q.sub(ci).toVar('twFr'), h = fract(sin(dot(ci, vec2(12.9898, 78.233)).add(rnd.mul(43.7)).add(1.3)).mul(437.5453)).toVar('twH'), h2 = fract(h.mul(57.31)).toVar('twH2');
    const p = vec2(f.x.mul(2).sub(1).mul(R.asp).mul(select(h.greaterThan(0.5), float(1), float(-1))), f.y).toVar('twP'), hash = (a, b, c) => fract(sin(a.mul(127.1).add(b.mul(311.7)).add(c)).mul(43758.5453));
    /* A: the best so far (its order; -1 none), tone, heart, bud. L: where it leans */
    const A = vec4(-1, 1, 0, 0).toVar('twA'), L = vec2(0).toVar('twL'), pitch = R.kind === 'flower' ? 1 / R.n : 0.2, far = max(smoothstep(pitch * 0.55, pitch * 1.1, fp), step(0.5, flat)).toVar('twFar');
    If(far.lessThan(0.999), () => {
      if (R.kind === 'flower') {
        const P = p.mul(R.n).toVar('twG'), c0 = floor(P).toVar('twG0'), near = float(1).sub(smoothstep(0.12, 0.35, fp.mul(R.n))).toVar('twNear'), fell = clamp(stage.sub(1.02), 0, 1).toVar('twFell'), shut = clamp(float(1).sub(stage), 0, 1).toVar('twShut');
        Loop({ start: int(0), end: int(9), type: 'int', condition: '<' }, ({ i }) => {
          const c = c0.add(vec2(float(i.mod(int(3))).sub(1), float(i.div(int(3))).sub(1))).toVar('twc'), a1 = hash(c.x, c.y, h.mul(91)).toVar('tw1'), a2 = fract(a1.mul(71.7)).toVar('tw2'), a3 = fract(a1.mul(913.3)).toVar('tw3'), m = c.add(0.5).add(vec2(a2, a3).sub(0.5).mul(0.8)).toVar('twm');
          const bud = step(a2.mul(0.7).add(a3.mul(0.3)), float(R.bud).add(shut.mul(0.8))).toVar('twb'), r = float(R.r).mul(a3.mul(0.25).add(0.82)).mul(mix(float(1), float(0.36), bud)).toVar('twr');
          /* the bunch's own outline: narrow at the foot, uneven, never cut by the card's edge */
          const y = m.y.div(R.n), side = abs(m.x).div(R.n).add(r.div(R.n)), wide = smoothstep(0.02, 0.3, y).mul(0.45).add(0.55).mul(float(1).sub(smoothstep(0.7, 1, y).mul(0.45))).mul(R.asp).mul(a2.mul(0.25).add(0.8));
          If(fract(a1.mul(37.9)).lessThan(float(R.keep).mul(float(1).sub(fell.mul(0.94)))).and(side.lessThan(wide)).and(y.greaterThan(r.div(R.n))).and(y.lessThan(float(1).sub(r.div(R.n)))).and(a1.greaterThan(A.x)), () => {
            /* a flower looks its own way: it is squeezed along one direction */
            const t = a2.mul(6.283), cs = cos(t).toVar(), sn = sin(t).toVar(), d = P.sub(m).toVar(), e = vec2(d.x.mul(cs).add(d.y.mul(sn)), d.y.mul(cs).sub(d.x.mul(sn)).div(a3.mul(0.42).add(0.58))).div(r).toVar('twe'), rr = length(e).toVar('twrr');
            const pt = abs(fract(atan(e.y, e.x).mul(5 / 6.2832).add(a1.mul(5))).sub(0.5)).mul(2).toVar('twpt'), edge = mix(float(0.86), float(1).sub(pt.mul(pt).mul(pt).mul(0.42)).sub(smoothstep(0.16, 0, pt).mul(0.14)), near.mul(float(1).sub(bud)));   /* five petals, each with its small notch */
            If(rr.lessThan(edge), () => {
              A.assign(vec4(a1, a1.mul(0.26).add(0.74).mul(mix(float(1), rr.mul(0.16).add(0.9).mul(float(1).sub(pt.mul(pt).mul(pt).mul(pt).mul(0.22))), near)), float(1).sub(smoothstep(0.1, 0.3, rr)).mul(near).mul(float(1).sub(bud)), bud)); L.assign(vec2(a2, a3).sub(0.5));
            }); });
        });
      } else {
        const rows = R.at.slice(0, CORDS), T = TSL.uniformArray(rows.map((l) => new THREE.Vector4(...l)), 'vec4');
        Loop({ start: int(0), end: int(Math.min(rows.length, CORDS)), type: 'int', condition: '<' }, ({ i }) => {
          const B = T.element(i).toVar('twB'), a1 = fract(h.mul(97.31).add(float(i).mul(0.618))).toVar('tw1'), a2 = fract(a1.mul(23.17).add(h2)).toVar('tw2'), an = B.z.add(a2.sub(0.5).mul(0.4)).toVar(), s = sin(an).toVar(), c = cos(an).toVar(), len = B.w.mul(a1.mul(0.26).add(0.84)).toVar('twl'), d = p.sub(B.xy).toVar(), a = d.x.mul(s).add(d.y.mul(c)).toVar('twa'), b = d.x.mul(c).sub(d.y.mul(s)).toVar('twb');
          const order = float(i).add(1).div(rows.length + 1).toVar('two');
          if (R.kind === 'tuft') {
            /* a tuft: needles from a short shoot's end, thrown forward and round; two rows, the front one shorter */
            const e = vec2(a.mul(R.long), b).toVar(), rr = length(e).div(len).toVar('twrr'), ph = atan(e.y, e.x).toVar('twph'), lv = TSL.exp2(clamp(floor(TSL.log2(max(fp.mul(R.m).div(len.mul(1.5)), 1e-3)).add(1.35)), 0, 2)).toVar('twsh');   /* needles finer than a pixel go in twos, then fours: the tuft stays a star, never a disc */
            If(rr.lessThan(1).and(abs(ph).lessThan(R.spread)), () => {
              const row = (n, off, reach, lift) => { const t = ph.mul(float(n / Math.PI).div(lv)).add(off).add(a1.mul(9)).toVar(), j = floor(t).toVar(), g = hash(j, a2.mul(31), float(off)).toVar(), dn = abs(t.sub(j).sub(0.5).add(g.sub(0.5).mul(0.5))).mul(Math.PI / n).mul(lv).mul(rr).mul(len), hw = float(R.w).mul(lv.mul(0.8).add(0.2)).mul(float(1).sub(rr.mul(0.45))).add(fp.mul(0.18));
                If(dn.lessThan(hw).and(rr.lessThan(g.mul(0.3).add(0.7).mul(reach))).and(order.add(lift).greaterThan(A.x)), () => { A.assign(vec4(order.add(lift), g.mul(0.5).add(0.66).mul(rr.mul(0.45).add(0.68)).mul(lift * 3 + 0.9), 0, 0)); L.assign(vec2(a1, a2).sub(0.5).add(vec2(s, c).mul(0.25))); }); };
              row(R.m, 0, 1, 0); row(R.m * 0.74, 5.5, 0.74, 0.07);
            });
            If(A.x.lessThan(0).and(abs(b).lessThan(0.009)).and(a.lessThan(len.mul(0.2))).and(a.greaterThan(abs(B.x).div(max(abs(s), 0.2)).mul(-1).sub(0.01))), () => { A.assign(vec4(0, 1, 1, 0)); });
          } else {
            /* a cord: needles in two ranks along it, leaning forward, shorter toward its tip */
            const x = abs(b).toVar(), foot = a.sub(x.mul(R.slope)).toVar('twft'), end = clamp(len.sub(foot).div(0.12), 0, 1), lv = TSL.exp2(clamp(floor(TSL.log2(max(fp.mul(R.nd), 1e-3)).add(1.7)), 0, 2)).toVar('twsh');
            If(foot.greaterThan(-0.01).and(foot.lessThan(len)).and(x.lessThan(R.nl)), () => {
              const row = (off, reach, lift) => { const t = foot.mul(R.nd).div(lv).add(off).add(step(0, b).mul(0.5)).add(a1.mul(9)).toVar(), j = floor(t).toVar(), g = hash(j, a2.mul(31).add(step(0, b).mul(3)), float(off)).toVar();
                If(abs(t.sub(j).sub(0.5).add(g.sub(0.5).mul(0.3))).lessThan(float(R.w).mul(float(1.15).sub(x.div(R.nl).mul(0.6)))).and(x.lessThan(float(R.nl).mul(reach).mul(g.mul(0.3).add(0.7)).mul(end.mul(0.6).add(0.4)))).and(order.add(lift).greaterThan(A.x)), () => { A.assign(vec4(order.add(lift), g.mul(0.5).add(0.66).mul(x.div(R.nl).mul(0.35).add(0.75)).mul(lift * 3 + 0.9), 0, 0)); L.assign(vec2(a1, a2).sub(0.5).add(vec2(select(b.lessThan(0), float(-0.2), float(0.2)), 0))); }); };
              row(0, 1, 0); row(0.37, 0.7, 0.05);
              If(x.lessThan(0.006).and(a.lessThan(len.mul(0.8))).and(lv.lessThan(1.5)), () => { A.assign(vec4(order.add(0.06), 1, 1, 0)); });
            });
          }
        });
      }
      /* the twig they stand on, seen in the gaps */
      If(A.x.lessThan(0).and(abs(p.x.add(sin(p.y.mul(5).add(h.mul(6))).mul(0.012))).lessThan(0.011)).and(p.y.lessThan(R.stem)).and(fp.lessThan(0.05)), () => { A.assign(vec4(0, 1, R.kind === 'flower' ? 0 : 1, R.kind === 'flower' ? 2 : 0)); });
    });
    /* far away: flowers close to one soft shape of the same area; needles to a brush over the whole card, a few long strokes fanned from its foot, dark in the heart and light at the tips, so a pine never turns into round leaves */
    if (R.brush) {
      const C = R.brush, c = vec2(u.mul(R.asp), v.add(C.foot)).toVar('twCb'), n = select(fp.div(k).lessThan(0.07), float(C.n), float(3)).toVar('twNb'), rr = length(c).div(1 + C.foot).toVar('twRb'), t = atan(c.x, c.y).div(C.half * 2).add(0.5).mul(n).toVar('twTb'), g = hash(floor(t), rnd.mul(31), 3.7).toVar('twGb');
      const on = abs(fract(t).sub(0.5).add(g.sub(0.5).mul(0.3))).lessThan(float(C.w * 0.5).mul(float(1.45).sub(rr.mul(0.75)))).and(rr.lessThan(g.mul(0.3).add(0.72))).and(t.greaterThan(0)).and(t.lessThan(n));
      If(far.greaterThan(0.5), () => { A.assign(vec4(select(on, float(0.5), float(-1)), rr.mul(0.55).add(0.48).add(g.mul(0.16)), 0, 0)); L.assign(vec2(g.sub(0.5), 0.2)); });
    } else {
      const hx = R.asp * 0.94, hy = 0.47, e = vec2(p.x.div(hx), p.y.sub(0.5).div(hy)), closed = float((R.fill * 2 * R.asp) / (Math.PI * hx * hy)).sub(dot(e, e)).add(sin(atan(e.y, e.x).mul(5).add(h.mul(40))).mul(0.1)).toVar('twCl');
      If(far.greaterThan(0.5), () => { A.assign(vec4(select(closed.greaterThan(0), float(0.5), float(-1)), h2.mul(0.2).add(0.8), 0, 0)); L.assign(vec2(h, h2).sub(0.5)); });
    }
    return mat3(A.xyz, vec3(A.w, L), vec3(h, h2, 0));
  })().toVar('twO');
  const A = S.element(0), B = S.element(1), fl = R.kind === 'flower';
  return { keep: A.x.greaterThanEqual(0), tone: A.y, heart: fl ? A.z : float(0), wood: fl ? step(1.5, B.x) : A.z, bud: fl ? B.x.mul(step(B.x, 1.5)) : float(0), lean: B.yz };
}
/** a petal's colour: the tree's own, a rose flush and yellow stamens at the heart, red buds, dark twigs */
export const PETAL = { flush: [0.72, 0.3, 0.34], stamen: [0.78, 0.6, 0.2], bud: [0.62, 0.16, 0.26], wood: [0.07, 0.045, 0.035], bark: [0.14, 0.08, 0.045] };
export const petalColour = (TSL, col, s, C = PETAL) => { const { mix, vec3, smoothstep, clamp } = TSL; return mix(mix(mix(mix(col.mul(s.tone).mul(vec3(1.03, 1, 0.965)), vec3(...C.flush), clamp(s.heart.mul(1.3), 0, 0.55)), vec3(...C.stamen), smoothstep(0.75, 0.95, s.heart).mul(0.6)), vec3(...C.bud).mul(s.tone), s.bud.mul(0.75)), vec3(...C.wood), s.wood); };
export const needleTone = (TSL, col, s, R, C = PETAL) => TSL.mix(col.mul(s.tone).mul(TSL.vec3(...(R.tint ?? [1, 1, 1]))), TSL.vec3(...C.bark), s.wood);
