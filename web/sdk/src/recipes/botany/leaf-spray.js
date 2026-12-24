// leaf-spray.js: A SHOOT OF REAL LEAVES, cut out of one bent card. @part job: a tree's leaves at their real size and outline: every piece of a crown is a short shoot whose leaves are drawn and cut out by numbers, no picture A big tree has some 250,000 leaves of 10 cm: as triangles (14 a lobed leaf) that is millions, so our crown drew a fifth of them, each a leaf 14 to 25 cm long of five corners. Here a piece of crown is a shoot as long as a real one (R.size metres) on two triangles, and this says which leaf of the shoot a pixel is on and where on that leaf, so leaf-real.js draws its veins, wax and underside as on any leaf. Its outline is exact at any distance. ALWAYS THE SAME SIZE: a crown's further levels keep fewer pieces and grow each; a grown piece holds more shoots (k by k), never larger leaves. FAR: the lobes go when a pixel is a twelfth of a leaf, their mean width stays; when a leaf is some three pixels the shoot closes to one soft patch of the same area, so nothing glitters. leafSpray(TSL, THREE, { u (-1..1 across the piece), v (0..1 along), rnd, metres (the piece's length) }, SPRAYS.oak) -> { keep (bool), u, v, ux, vx (the leaf's own place and its screen steps), rnd (the leaf's), shade, tilt, stem } A new tree is a row: size the shoot's length, asp its half width over length, leaves [foot x, foot y, turn (rad, 0 up the shoot), length] in shoot lengths, the lowest first (the last lies on top), W half width over length of a leaf, peak where it is widest, blunt how round its ends are, lobes a side, depth of the bays, slant how far the lobes point forward, stalk, fill the share of the piece that is leaf (measured)
export const SPRAYS = {
  oak: { size: 0.25, asp: 0.46, W: 0.3, peak: 0.62, blunt: 0.62, lobes: 4.6, depth: 0.62, slant: 0.42, stalk: 0.05, stem: 0.6, fill: 0.37,
    leaves: [[0, 0.1, -0.95, 0.4], [0, 0.2, 1.0, 0.41], [0, 0.34, -1.25, 0.42], [0, 0.42, 1.2, 0.42], [0, 0.5, -0.62, 0.44], [0, 0.53, 0.55, 0.44], [0, 0.56, -0.03, 0.44]] },
};
const FADE = [0.045, 0.12], SHUT = [0.24, 0.5];   /* a pixel in leaf lengths: the lobes go, the shoot closes */
export const shootsIn = (metres, R) => Math.max(1, Math.min(5, Math.floor(metres / R.size + 0.8)));
export function leafSpray(TSL, THREE, o, R = SPRAYS.oak) {
  const { Fn, If, Loop, float, int, vec2, vec3, vec4, mat3, abs, clamp, cos, dFdx, dFdy, dot, floor, fract, length, max, min, mix, pow, select, sin, smoothstep, sign, step } = TSL, N = R.leaves.length;
  const T = TSL.uniformArray(R.leaves.map((l) => new THREE.Vector4(...l)), 'vec4'), u = float(o.u), v = float(o.v), rnd = float(o.rnd).toVar('spR'), al = Math.log(0.5) / Math.log(R.peak);
  const k = clamp(floor(float(o.metres).div(R.size).add(0.8)), 1, 5).toVar('spK'), dx = vec2(dFdx(u).mul(R.asp), dFdx(v)).mul(k).toVar('spDx'), dy = vec2(dFdy(u).mul(R.asp), dFdy(v)).mul(k).toVar('spDy'), fp = max(length(dx), length(dy)).div(0.42).toVar('spF');
  const S = Fn(() => {
    const q = vec2(u.mul(0.5).add(0.5), v).mul(k).toVar('spQ'), ci = clamp(floor(q), vec2(0), vec2(k.sub(1))).toVar('spC'), f = q.sub(ci).toVar('spFr'), h = fract(sin(dot(ci, vec2(12.9898, 78.233)).add(rnd.mul(43.7)).add(1.3)).mul(437.5453)).toVar('spH');
    const fx = select(h.greaterThan(0.5), float(1), float(-1)).toVar('spFx'), p = vec2(f.x.mul(2).sub(1).mul(R.asp).mul(fx), f.y).toVar('spP');
    const lob = float(1).sub(smoothstep(FADE[0], FADE[1], fp)).toVar('spLb'), best = float(-1).toVar('spB'), where = vec4(0).toVar('spW'), dir = vec3(0, 1, 1).toVar('spD');
    If(fp.lessThan(SHUT[1]), () => { Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => {
      const L = T.element(i).toVar('spL'), r = fract(h.mul(97.31).add(float(i).mul(0.618)).add(fract(h.mul(13.7)).mul(3.1))).toVar('spLr'), r2 = fract(r.mul(23.17)), an = L.z.add(r2.sub(0.5).mul(0.5)).toVar('spA'), s = sin(an).toVar('spS'), c = cos(an).toVar('spCo'), len = L.w.mul(r.mul(0.3).add(0.8)).toVar('spLe'), d = p.sub(L.xy), a = d.x.mul(s).add(d.y.mul(c)).div(len).toVar('spAl'), b = d.x.mul(c).sub(d.y.mul(s)).div(len).toVar('spAc'), w = abs(b).toVar('spAb');
      If(a.greaterThan(0).and(a.lessThan(1)).and(w.lessThan(R.W)), () => {
        /* the blade: widest at peak, round at both ends, its lobes leaning forward, a side half a lobe behind the other; a thin stalk */
        const t = clamp(a.sub(R.stalk).div(1 - R.stalk), 0, 1).toVar('spT'), body = pow(max(sin(pow(t, al).mul(Math.PI)), 0), R.blunt).mul(R.W), bay = float(1).sub(pow(abs(sin(t.sub(w.mul(R.slant)).mul(R.lobes).add(sign(b).mul(0.23)).add(r2.mul(0.3)).mul(Math.PI))), 0.62)), deep = smoothstep(0.02, 0.3, t).mul(float(1).sub(smoothstep(0.82, 1, t).mul(0.75))).mul(R.depth);
        const hw = max(body.mul(float(1).sub(deep.mul(mix(float(0.3), bay, lob)))), select(t.lessThanEqual(0), float(0.013), float(0)));
        If(hw.greaterThan(w), () => { best.assign(1); where.assign(vec4(b.div(R.W), a, r, float(i).add(1).div(N))); dir.assign(vec3(s, c, len)); }); }); }); });
    const far = smoothstep(SHUT[0], SHUT[1], fp).toVar('spFa'), e = vec2(p.x.div(R.asp * 0.92), p.y.sub(0.52).div(0.48)), patch = float((R.fill * 2 * R.asp) / (Math.PI * R.asp * 0.92 * 0.48)).sub(dot(e, e)).toVar('spPa');
    If(far.greaterThan(0).and(mix(best, patch, far).greaterThan(0)).and(best.lessThan(0)), () => { where.assign(vec4(0, 0.5, h, 0.8)); }); If(far.greaterThan(0), () => { best.assign(mix(best, patch, far)); });
    const stem = step(abs(p.x), float(0.009)).mul(step(p.y, R.stem)).mul(step(best, 0)).mul(step(fp, 0.05)).toVar('spSt');
    return mat3(vec3(max(best, stem), where.xy), vec3(where.zw, stem), dir.mul(vec3(fx, 1, 1)));
  })().toVar('spO');
  const A = S.element(0), B = S.element(1), D = S.element(2), fx = sign(D.x), len = D.z, g = (d) => vec2(d.x.mul(D.y).sub(d.y.mul(D.x)).div(len.mul(R.W)), d.x.mul(D.x).add(d.y.mul(D.y)).div(len));
  void fx; const gx = g(dx), gy = g(dy);
  return { keep: A.x.greaterThan(0), u: A.y, v: A.z, ux: vec2(gx.x, gy.x), vx: vec2(gx.y, gy.y), rnd: B.x, shade: B.y, stem: B.z, tilt: vec2(fract(B.x.mul(7.31)).sub(0.5).mul(1.1).add(sign(A.y).mul(0.28)), fract(B.x.mul(3.77)).sub(0.45).mul(0.9)) };
}
