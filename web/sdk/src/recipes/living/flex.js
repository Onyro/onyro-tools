// living/flex.js: HOW A LIVING THING GIVES TO THE CURRENT: one block for every organism, read from the page's ONE wind (fields/wind.js; its behaviour 'current' is the slow one-way flow), never a clock of its own. The mesh carries `flex` (contract.js): the share of its size a point travels under a full current, 0 at the hold, added up through every host, so a blade on a float on a stipe moves by the sum and no join opens. The pose: everything goes downstream (a steady push with a slow swell on it, never back past upright), the tip later than the foot (the swell climbs the body), a little across, and it dips as it leans, so it does not stretch. poseAt(mesh, { strength 0..1, t (s), dir [x, z], at [x, z] }) -> positions the CPU twin (checks, thumbnails) flexNode(TSL, W.nodes(THREE, TSL), o) -> local position node o: { position (the instance's world position), qInv (v) -> v in the copy's frame, size (m, float or uniform), force (0..1.5, a uniform: how strong the water is here), local } Meshlets (static clusters) draw the rest pose; the LOD service's moving material and the playground stage take flexNode. The breath and the touch poses are recipes-alive's block: they add after this one.
export const FLEX = { push: 0.60, swell: 0.32, lag: 1.9, across: 0.11, dip: 0.34 };
export function poseAt(m, o = {}) {
  const P = m.positions, B = m.packB, k = o.strength ?? 1, t = o.t ?? 0, d = o.dir ?? [1, 0], l = Math.hypot(d[0], d[1]) || 1, dx = d[0] / l, dz = d[1] / l, S = m.size, ph = ((o.at?.[0] ?? 0) * dx + (o.at?.[1] ?? 0) * dz) * 0.11, out = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) { const f = B[i + 2], g = Math.sin(t * 0.6 - ph - f * FLEX.lag), a = f * S * k * (FLEX.push + FLEX.swell * g), c = f * S * k * FLEX.across * Math.sin(t * 0.37 - ph * 1.7 - f * 2.6 + 1.3); out[i] = P[i] + dx * a - dz * c; out[i + 1] = P[i + 1] - FLEX.dip * f * a; out[i + 2] = P[i + 2] + dz * a + dx * c; }
  return out;
}
export function flexNode(TSL, N, o) {
  const { Fn, float, vec3, sin, attribute, positionGeometry } = TSL, { U, gust, dirAt } = N;
  return Fn(() => {
    const p = o.local ?? positionGeometry, f = attribute('flex', 'float'), ip = o.position, S = float(o.size).mul(o.force ?? float(1)), dw = dirAt(ip.x, ip.z), lag = f.mul(FLEX.lag);
    const g = gust(ip.x, ip.z, U.t.sub(lag)).mul(2).sub(1), a = f.mul(S).mul(U.k).mul(g.mul(FLEX.swell).add(FLEX.push)).toVar(), c = f.mul(S).mul(U.k).mul(FLEX.across).mul(sin(U.t.mul(0.62).sub(f.mul(2.6)).add(ip.x.add(ip.z).mul(0.19)).add(1.3)));
    const w = vec3(dw.x.mul(a).sub(dw.y.mul(c)), f.mul(a).mul(-FLEX.dip), dw.y.mul(a).add(dw.x.mul(c)));
    return p.add(o.qInv ? o.qInv(w) : w);
  })();
}
