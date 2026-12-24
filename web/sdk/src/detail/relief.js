// MICRO-RELIEF: parallax occlusion over a height tile, and the self-shadow the sun casts across it, so the gaps between stones read deep and dark from a metre away and a stone hides the back of the gap beside it at a grazing angle. Adapted from reference/oss/threejs-silhouette-pom (SkyeShark, MIT: parallaxOcclusionUV and its shadow march), rewritten for our case: 1 the proudest face). Silhouette clipping is not used yet (the coping's outline is real geometry). frameOf(TSL, o) the wall frame in the mesh's own space: { uvM (metres), T, B, N, side } from positionLocal and normalLocal (as kit/masonry.js maps its courses) marchOf(TSL, o) { uv, depth } the tile coordinate the view ray lands on, and its depth (0 the top, 1 the deepest) shadowOf(TSL, o) 0..1 the light reaching the landed point along the sun (1 lit), for a sun given in world space
/*
 * the wall frame (local space): along the face (T), up the face (B), out of it (N); a top face takes the plan (x, -z). uvM in metres.
 * o.frame: the direction the tile is laid by, when the mesh's own normals curve (a cope stone's rounded arrises swirled the tile along
 * them); the frame is then laid from it and T, B straightened against the true normal, so the light still follows the surface.
 */
export function frameOf(TSL, o = {}) {
  const { vec2, vec3, normalize, abs, step, mix, dot, positionLocal, normalLocal } = TSL;
  const nT = normalize(normalLocal).toVar(), n = (o.frame ? normalize(o.frame) : nT).toVar(), p = positionLocal, side = step(abs(n.y), 0.7).toVar();
  const fd = normalize(vec2(n.z.negate(), n.x).add(vec2(1e-5, 0))).toVar();
  const T0 = normalize(mix(vec3(1, 0, 0), vec3(fd.x, 0, fd.y), side)).toVar();
  const B0 = normalize(mix(vec3(0, 0, -1), vec3(0, 1, 0).sub(n.mul(n.y)), side)).toVar();
  const uvM = mix(vec2(p.x, p.z.negate()), vec2(dot(p.xz, fd), p.y), side).toVar();
  if (!o.frame) return { uvM, T: T0, B: B0, N: n, side };
  const T = normalize(T0.sub(nT.mul(dot(nT, T0))).add(vec3(1e-5, 0, 0))).toVar(), B = normalize(B0.sub(nT.mul(dot(nT, B0))).sub(T.mul(dot(T, B0))).add(vec3(0, 1e-5, 0))).toVar();
  return { uvM, T, B, N: nT, side };
}

/**
 * Parallax occlusion over tile `tex` (r: height, 1 = top) at tile coordinate `uv`.
 *   o: { tex, uv, T, B, N (local frame), tileM (vec2: the tile's size in metres, scaled), depthM (float: the deepest gap in metres), k (0..1: 0 skips the march), minLayers, maxLayers }
 */
export function marchOf(TSL, o) {
  const { Fn, If, Loop, Break, float, vec3, vec4, normalize, dot, max, abs, mix, clamp, texture, positionLocal, cameraPosition, modelWorldMatrixInverse } = TSL;
  const { tex, uv, T, B, N, tileM, depthM, k, minLayers = 10, maxLayers = 32 } = o;
  return Fn(() => {
    const camL = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, V = normalize(positionLocal.sub(camL));
    const vt = vec3(dot(V, T), dot(V, B), dot(V, N)).toVar();
    const layers = mix(float(maxLayers), float(minLayers), clamp(abs(vt.z), 0, 1)).floor().toVar(), dl = float(1).div(layers).toVar();
    // the ray goes into the surface: the comb. A ray at a grazing angle travels up to 3.6 times the tile's depth sideways under the surface (36 cm on a 10 cm dry-stone tile, two courses), so it lands on the far flanks of other stones and a stone's end repeats down a gap in teeth; The depth now eases off at a grazing view (to 0.3 of itself under 13 degrees off the face, whole above 27 degrees): the silhouettes stay, the teeth and the smears along the flanks go.
    const graze = mix(float(0.3), float(1), TSL.smoothstep(0.22, 0.45, abs(vt.z))).toVar();
    const shift = vt.xy.div(max(vt.z.negate(), 0.28)).mul(depthM).div(tileM).mul(k).mul(graze), duv = shift.mul(dl).toVar();
    const depthAt = (c) => float(1).sub(texture(tex, c).level(0).x);
    const jit = TSL.fract(float(52.9829189).mul(TSL.fract(TSL.dot(TSL.screenCoordinate.xy, TSL.vec2(0.06711056, 0.00583715))))).mul(0.5);
    const cur = uv.toVar(), layer = float(0).toVar(), dCur = float(0).toVar(), res = vec3(uv, 0).toVar();
    If(k.greaterThan(0.002), () => {
      cur.addAssign(duv.mul(jit)); layer.addAssign(dl.mul(jit));
      dCur.assign(depthAt(cur));
      Loop({ start: 0, end: maxLayers, type: 'int' }, ({ i }) => {
        If(layer.greaterThanEqual(dCur).or(float(i).greaterThanEqual(layers)), () => { Break(); });
        cur.addAssign(duv); layer.addAssign(dl); dCur.assign(depthAt(cur));
      });
      // the crossing between the last two layers: a few halvings (the linear step alone left stair-steps at grazing angles), then the reference's linear blend
      const lo = cur.sub(duv).toVar(), loL = layer.sub(dl).toVar(), hi = cur.toVar(), hiL = layer.toVar();
      Loop({ start: 0, end: 5, type: 'int' }, () => {
        const mUV = lo.add(hi).mul(0.5), mL = loL.add(hiL).mul(0.5), dm = depthAt(mUV);
        If(mL.greaterThanEqual(dm), () => { hi.assign(mUV); hiL.assign(mL); }).Else(() => { lo.assign(mUV); loL.assign(mL); });
      });
      const dHi = depthAt(hi), after = hiL.sub(dHi), before = depthAt(lo).sub(loL), w = clamp(after.div(max(after.add(before), 1e-4)), 0, 1);
      res.assign(vec3(mix(hi, lo, w), mix(dHi, loL, w)));
    });
    return res;
  })();
}

/**
 * The sun's light reaching the landed point across the height tile (1 lit, 0 in the shadow of a stone): a short march up toward the sun, nearer blockers weigh more (a soft penumbra).
 *   o: { tex, uv (landed), depth (landed, 0..1), T, B, N, tileM, depthM, sun (world direction toward the sun, vec3 node), k, steps, strength }
 */
export function shadowOf(TSL, o) {
  const { Fn, If, Loop, float, vec3, vec4, normalize, dot, max, clamp, texture, modelWorldMatrixInverse } = TSL;
  const { tex, uv, depth, T, B, N, tileM, depthM, sun, k, steps = 16, strength = 3 } = o;
  return Fn(() => {
    const Ll = normalize(modelWorldMatrixInverse.mul(vec4(sun, 0)).xyz), lt = vec3(dot(Ll, T), dot(Ll, B), dot(Ll, N)).toVar(), lit = float(1).toVar();
    If(k.greaterThan(0.002).and(lt.z.greaterThan(0.02)), () => {
      const h0 = float(1).sub(depth).add(0.02), rise = float(1).sub(h0).max(0).div(steps).toVar(), stepUV = lt.xy.div(max(lt.z, 0.08)).mul(depthM).div(tileM).mul(rise).toVar();
      const p = uv.toVar(), rh = h0.toVar(), prox = float(1).toVar(), occ = float(0).toVar();
      Loop({ start: 0, end: steps, type: 'int' }, () => {
        p.addAssign(stepUV); rh.addAssign(rise); prox.subAssign(1 / steps);
        occ.assign(max(occ, texture(tex, p).level(0).x.sub(rh).mul(prox)));
      });
      lit.assign(clamp(float(1).sub(occ.mul(strength).mul(k)), 0, 1));
    });
    return lit;
  })();
}
