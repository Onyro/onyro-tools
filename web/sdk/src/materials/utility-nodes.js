// utility-nodes.js: Fresnel, Curvature, Irradiance / AO and Anisotropy as small blocks that any material takes. Each outputs a 0..1 MASK (and a colour where that makes sense) so they combine like Redshift's ramps: a mask drives a mix, a roughness, an emission or a block transition. Every knob is a uniform (R6: moving one builds no new pipeline); the only structural choice is where curvature and occlusion come from (screen or a mesh attribute). The JS twins give the same numbers on the CPU (tests, the planner's previews). const F = fresnelNode(T, { power, bias, ior, inner, outer }) F.mask (0 facing, 1 at grazing), F.color = mix(inner, outer, mask), F.reflect (Schlick at ior), F.U, F.set(v) const C = curvatureNode(T, { scale, source: 'screen' | 'attribute' }) C.k (1/m, + convex), C.mask (0.5 flat, 1 convex, 0 concave), C.convex, C.concave (0..1 each) const I = irradianceNode(T, { sky, ground, key, keyDir, wrap, cavity, curvature: C, source }) I.color (cheap incoming light), I.ao (0..1), I.mask (0..1 light) const A = anisotropyNode(T, { strength, rotation, flow }) A.node (vec2 for MeshPhysicalNodeMaterial.anisotropyNode), A.mask (0..1 brushed highlight band), A.angle twins: fresnelJS(cos, knobs), curvatureJS({ dPx, dPy, dNx, dNy }), curvatureMaskJS(k, scale), irradianceJS(n, knobs, ao), anisotropyMaskJS(t, h, sharpness) Words for the planner: UTILITY_WORDS. Knobs and ranges: UTILITY_KNOBS.

export const UTILITY_KNOBS = {
  fresnel: { power: [5, 0.5, 12], bias: [0, 0, 1], ior: [1.5, 1, 3] },
  curvature: { scale: [0.4, 0.01, 4] },
  irradiance: { wrap: [0.5, 0, 1], cavity: [0.6, 0, 1], keyStrength: [1, 0, 4], skyStrength: [0.6, 0, 4] },
  anisotropy: { strength: [0.8, 0, 1], rotation: [0, -3.1416, 3.1416], sharpness: [24, 1, 256] },
};
export const UTILITY_WORDS = {
  fresnel: ['fresnel', 'facing ratio', 'edge glow', 'rim', 'rim light', 'grazing', 'sheen at the edge'],
  curvature: ['curvature', 'convex', 'concave', 'edges', 'cavities', 'edge wear', 'ridges'],
  irradiance: ['irradiance', 'ambient occlusion', 'ao', 'occlusion', 'incoming light', 'cavity dirt'],
  anisotropy: ['anisotropy', 'anisotropic', 'brushed', 'directional finish', 'streaked highlight', 'hair highlight'],
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lin = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255); return c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); };
export const linearOf = lin;

// ------------------------------------------------------------------------------------------------ twins
export function fresnelJS(cosTheta, { power = 5, bias = 0, ior = 1.5 } = {}) {
  const c = clamp01(cosTheta), g = (1 - c) ** power, f0 = ((ior - 1) / (ior + 1)) ** 2;
  return { mask: clamp01(bias + (1 - bias) * g), reflect: f0 + (1 - f0) * (1 - c) ** 5 };
}
/** mean curvature from screen derivatives of position and normal: (dN.dP) / |dP|^2 summed over x and y. +1/R on a sphere, -1/R inside a bowl */
export function curvatureJS({ dPx, dPy, dNx, dNy }) { return (dot3(dNx, dPx) + dot3(dNy, dPy)) / Math.max(dot3(dPx, dPx) + dot3(dPy, dPy), 1e-12); }
export const curvatureMaskJS = (k, scale = 0.4) => ({ mask: clamp01(0.5 + 0.5 * k * scale), convex: clamp01(k * scale), concave: clamp01(-k * scale) });
export function irradianceJS(n, { sky = '#bcd0ff', ground = '#3a3430', key = '#fff2e0', keyDir = [0.4, 0.8, 0.45], wrap = 0.5, keyStrength = 1, skyStrength = 0.6 } = {}, ao = 1) {
  const l = Math.hypot(...keyDir), L = keyDir.map((v) => v / l), hemi = clamp01(n[1] * 0.5 + 0.5), S = lin(sky), G = lin(ground), K = lin(key);
  const kd = clamp01((dot3(n, L) + wrap) / (1 + wrap)), col = [0, 1, 2].map((i) => ((G[i] + (S[i] - G[i]) * hemi) * skyStrength + K[i] * kd * keyStrength) * ao);
  return { color: col, mask: clamp01((0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2]) / Math.max(skyStrength + keyStrength, 1e-6)) };
}
/** the brushed band: 1 where the half vector is across the streaks (sin(T,H) = 1), falling off with sharpness */
export const anisotropyMaskJS = (t, h, sharpness = 24) => { const th = dot3(t, h); return Math.max(0, 1 - th * th) ** (sharpness / 2); };

// ------------------------------------------------------------------------------------------------ TSL
/** a uniform vec3 colour from an sRGB hex; .setHex(hex) writes it */
export function colorUniform(T, hex) {
  const c = lin(hex), u = T.uniform(T.vec3(c[0], c[1], c[2]));
  u.setHex = (h) => { const v = lin(h); u.value.set(v[0], v[1], v[2]); }; return u;
}

export function fresnelNode(T, o = {}) {
  const { float, uniform, clamp, dot, pow, mix } = T;
  const U = { power: un(T, o.power, 5), bias: un(T, o.bias, 0), ior: un(T, o.ior, 1.5), inner: colorUniform(T, o.inner ?? '#000000'), outer: colorUniform(T, o.outer ?? '#ffffff') };
  const N = o.normal ?? T.normalView, V = o.view ?? T.positionViewDirection;
  const c = clamp(dot(N, V), 0, 1).toVar(), om = float(1).sub(c);
  const mask = clamp(U.bias.add(float(1).sub(U.bias).mul(pow(om, U.power))), 0, 1).toVar();
  const r0 = U.ior.sub(1).div(U.ior.add(1)), f0 = r0.mul(r0), reflect = f0.add(float(1).sub(f0).mul(pow(om, 5)));
  return { mask, color: mix(U.inner, U.outer, mask), reflect, cos: c, U, set: (v) => setU(U, v) };
}

export function curvatureNode(T, o = {}) {
  const { float, uniform, clamp, dot, dFdx, dFdy, max, attribute } = T;
  const U = { scale: un(T, o.scale, 0.4) };
  let k;
  if (o.source === 'attribute') k = float(attribute('curvature', 'float'));   /* C18: the welded-mesh curvature (Loom prepareGeometry), 1/m */
  else {
    const P = o.position ?? T.positionWorld, N = o.normal ?? T.normalWorldGeometry ?? T.normalWorld;
    const px = dFdx(P), py = dFdy(P), nx = dFdx(N), ny = dFdy(N);
    k = dot(nx, px).add(dot(ny, py)).div(max(dot(px, px).add(dot(py, py)), float(1e-12)));
  }
  k = k.toVar();
  const ks = k.mul(U.scale);
  return { k, mask: clamp(ks.mul(0.5).add(0.5), 0, 1), convex: clamp(ks, 0, 1), concave: clamp(ks.negate(), 0, 1), U, set: (v) => setU(U, v) };
}

export function irradianceNode(T, o = {}) {
  const { float, uniform, clamp, dot, mix, vec3, normalize, attribute } = T;
  const U = { wrap: uniform(o.wrap ?? 0.5), cavity: uniform(o.cavity ?? 0.6), keyStrength: uniform(o.keyStrength ?? 1), skyStrength: uniform(o.skyStrength ?? 0.6),
    sky: colorUniform(T, o.sky ?? '#bcd0ff'), ground: colorUniform(T, o.ground ?? '#3a3430'), key: colorUniform(T, o.key ?? '#fff2e0'), keyDir: uniform(vec3(...(o.keyDir ?? [0.4, 0.8, 0.45]))) };
  const N = o.normal ?? T.normalWorld, L = normalize(U.keyDir);
  const meshAO = o.source === 'attribute' ? float(attribute('occlusion', 'float')) : float(1);
  const cav = o.curvature ? o.curvature.concave : float(0);
  const ao = clamp(meshAO.mul(float(1).sub(U.cavity.mul(cav))), 0, 1).toVar();
  const hemi = clamp(N.y.mul(0.5).add(0.5), 0, 1), kd = clamp(dot(N, L).add(U.wrap).div(U.wrap.add(1)), 0, 1);
  const color = mix(U.ground, U.sky, hemi).mul(U.skyStrength).add(U.key.mul(kd.mul(U.keyStrength))).mul(ao).toVar();
  const mask = clamp(dot(color, vec3(0.2126, 0.7152, 0.0722)).div(T.max(U.skyStrength.add(U.keyStrength), float(1e-6))), 0, 1);
  return { color, ao, mask, U, set: (v) => setU(U, v) };
}

export function anisotropyNode(T, o = {}) {
  const { float, uniform, vec2, cos, sin, atan, dot, pow, max, normalize, clamp } = T;
  const U = { strength: un(T, o.strength, 0.8), rotation: un(T, o.rotation, 0), sharpness: un(T, o.sharpness, 24) };
  const tW = T.tangentWorld, bW = T.bitangentWorld;
  const base = o.flow ? atan(dot(o.flow, bW), dot(o.flow, tW)) : float(0);   /* a flow field (world vec3) sets the direction, projected into the tangent frame */
  const angle = base.add(U.rotation).toVar();
  const node = vec2(cos(angle), sin(angle)).mul(U.strength);
  const dirW = normalize(tW.mul(cos(angle)).add(bW.mul(sin(angle))));
  const H = normalize(T.cameraPosition.sub(T.positionWorld).normalize().add(normalize(o.lightDir ?? T.vec3(0.4, 0.8, 0.45))));
  const th = dot(dirW, H), mask = clamp(pow(max(float(1).sub(th.mul(th)), float(0)), U.sharpness.mul(0.5)).mul(U.strength), 0, 1);
  return { node, mask, angle, dir: dirW, U, set: (v) => setU(U, v) };
}

const un = (T, v, d) => (v && v.isNode ? v : T.uniform(v ?? d));   /* a knob given as a node (a look's own uniform) is used as is */
function setU(U, v = {}) {
  for (const [k, x] of Object.entries(v)) {
    const u = U[k]; if (!u) continue;
    if (typeof x === 'string' && u.setHex) u.setHex(x); else if (Array.isArray(x) && u.value?.set) u.value.set(...x); else if (typeof x === 'number') u.value = x;
  }
  return { rebuild: false };
}
export { setU };

/**
 * The four blocks as knobs on ANY node material (a block blend, a class preset, a look): attach once (structural), then every knob is a uniform, all off (0) by default.
 *   const lay = utilityLayer(env, material, { anisotropy: true, curvatureSource: 'screen' | 'attribute' })
 *   lay.set({ fresnel, power, rim, edgeWear, wearColor, ao, cavity, anisotropy, rotation })   -> { rebuild: false }
 *   fresnel   0..1 mixes the rim colour in by the Fresnel mask (power)     edgeWear 0..1 lightens convex edges toward wearColor by the Curvature mask
 *   ao        0..1 darkens by the Irradiance / AO term (cavity: how much concave curvature occludes)   anisotropy 0..1 (physical materials only), rotation (radians)
 */
export function utilityLayer(env, mat, o = {}) {
  const T = env.TSL, { float, mix, uniform } = T;
  const F = fresnelNode(T, { power: o.power ?? 3, outer: o.rim ?? '#ffffff' }), C = curvatureNode(T, { source: o.curvatureSource ?? 'screen' });
  const I = irradianceNode(T, { curvature: C, cavity: o.cavity ?? 0.6 }), U = { fresnel: uniform(0), edgeWear: uniform(0), ao: uniform(0), wearColor: colorUniform(T, o.wearColor ?? '#d8d0c4'),
    power: F.U.power, rim: F.U.outer, cavity: I.U.cavity, scale: C.U.scale };
  const base = mat.colorNode ?? T.materialColor;
  const c1 = mix(base, F.U.outer, F.mask.mul(U.fresnel)), c2 = mix(c1, U.wearColor, C.convex.mul(U.edgeWear));
  mat.colorNode = c2.mul(mix(float(1), I.ao, U.ao));
  let A = null;
  if (o.anisotropy && mat.isMeshPhysicalNodeMaterial) { A = anisotropyNode(T, { strength: 0 }); U.anisotropy = A.U.strength; U.rotation = A.U.rotation; mat.anisotropyNode = A.node; mat.anisotropy = 1; }
  mat.needsUpdate = true;
  return { U, fresnel: F, curvature: C, irradiance: I, anisotropy: A, set: (v) => setU(U, v) };
}
