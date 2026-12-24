// Where a pattern lives on a surface. The kit's noises are solid (3D), so they need no UVs on any mesh; projection picks the space they live in, and triplanar projects 2D things (a photo texture, a stranger's map) onto any mesh with no UVs. world() p and n in world space, derived from the view-space values three already passes (positionView, normalView): no new varyings object() p and n in the mesh's own space (the pattern rides the mesh as it moves; two varyings) triplanar(sample, p, n, sharp) sample(uv, axis) -> any value; blended by the normal's axes (sharp: how hard the seams are) triplanarTexture(tex, p, n, scale, sharp) triplanarD(sample2, p, n, sharp) sample2(uv, axis) -> vec3(value, d/du, d/dv): a dual with the plane gradients lifted back to 3D, so a projected height bumps exactly Every space also gives toView(n): the normal for the material's normalNode (view space).
const cache = new WeakMap();

export function projectKit(TSL) {
  let K = cache.get(TSL); if (K) return K;
  const { vec3, vec4, abs, pow, dot, normalize, texture, cameraWorldMatrix, cameraViewMatrix, positionView, normalViewGeometry: normalView, positionLocal, normalLocal, transformNormalToView } = TSL;
  const world = () => ({ name: 'world', p: cameraWorldMatrix.mul(vec4(positionView, 1)).xyz, n: normalize(cameraWorldMatrix.mul(vec4(normalView, 0)).xyz), toView: (n) => normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz) });
  const object = () => ({ name: 'object', p: positionLocal, n: normalize(normalLocal), toView: (n) => normalize(transformNormalToView(n)) });
  const weights = (n, sharp = 4) => { const w = pow(abs(n), vec3(sharp)).toVar(); return w.div(dot(w, vec3(1))); };
  const triplanar = (sample, p, n, sharp = 4) => { const w = weights(n, sharp); return sample(p.yz, 0).mul(w.x).add(sample(p.zx, 1).mul(w.y)).add(sample(p.xy, 2).mul(w.z)); };
  const triplanarTexture = (tex, p, n, scale = 1, sharp = 4) => triplanar((uv) => texture(tex, uv.mul(scale)), p, n, sharp);
  const triplanarD = (sample2, p, n, sharp = 4) => {
    const w = weights(n, sharp), a = sample2(p.yz, 0).toVar(), b = sample2(p.zx, 1).toVar(), c = sample2(p.xy, 2).toVar();
    return vec4(a.x.mul(w.x).add(b.x.mul(w.y)).add(c.x.mul(w.z)), vec3(0, a.y, a.z).mul(w.x).add(vec3(b.z, 0, b.y).mul(w.y)).add(vec3(c.y, c.z, 0).mul(w.z)));
  };
  K = { world, object, weights, triplanar, triplanarTexture, triplanarD };
  cache.set(TSL, K);
  return K;
}
