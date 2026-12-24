// Real glass: refraction through the object's OWN thickness, on any shape. An option on glassMember (off by default: today's glass is unchanged). { pass, ior, dispersion, absorb } }) The maths (refractDir, fresnelSchlick, beerLambert, channelIor) is plain JS here and mirrored in TSL below; thickness = back-face view depth (target) minus the front surface's view depth: the true path through the body, whatever the shape refraction = the frame behind (viewportSharedTexture) sampled at the screen point the bent ray reaches after that path; entry normal bends it in, the exit normal (approximated by the front normal flipped) bends it out TIR when Snell has no solution the ray reflects: the sample falls back to the reflected direction's screen point, then the ambient colour absorb Beer-Lambert: pow(tint, thickness * absorb), tint the member's colour dispersion a different IOR per channel (red lowest, blue highest): three taps

export const GLASS_IOR = 1.5;
export const REAL_LAYER = 27;

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function fresnelSchlick(cosT, f0 = 0.04) { return f0 + (1 - f0) * Math.pow(1 - Math.min(1, Math.max(0, cosT)), 5); }
// I the incoming direction, N the surface normal facing the incoming side (both unit), eta = n1 / n2; returns the refracted unit direction, or null on total internal reflection
export function refractDir(I, N, eta) {
  const c = -dot3(N, I), k = 1 - eta * eta * (1 - c * c);
  if (k < 0) return null;
  const s = eta * c - Math.sqrt(k);
  return [eta * I[0] + s * N[0], eta * I[1] + s * N[1], eta * I[2] + s * N[2]];
}
export function reflectDir(I, N) { const d = 2 * dot3(N, I); return [I[0] - d * N[0], I[1] - d * N[1], I[2] - d * N[2]]; }
export const beerLambert = (tint, thickness, absorb = 1) => tint.map((t) => Math.pow(Math.min(1, Math.max(1e-4, t)), thickness * absorb));
// channel IORs: red below, blue above the base; dispersion 0 is one IOR for all
export const channelIor = (ior = GLASS_IOR, dispersion = 0.35) => [ior - 0.04 * dispersion, ior, ior + 0.08 * dispersion];

export function realGlassPass(THREE, TSL, o = {}) {
  const { MeshBasicNodeMaterial } = THREE;
  const { vec4, positionView, texture } = TSL;
  const scale = o.scale ?? 0.5, marked = new Set();
  const target = new THREE.RenderTarget(2, 2, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true });
  const back = new MeshBasicNodeMaterial({ side: THREE.BackSide }); back.colorNode = vec4(positionView.z.negate(), 0, 0, 1); back.name = 'real-glass-back'; back.fog = false;   /* it writes a distance, not a colour: the scene's air (a fog node) must not change it */
  const tex = texture(target.texture);
  const size = new THREE.Vector2();
  return {
    target, texture: tex, back,
    mark(mesh) { mesh.layers.enable(REAL_LAYER); marked.add(mesh); return mesh; },
    unmark(mesh) { mesh.layers.disable(REAL_LAYER); marked.delete(mesh); },
    get count() { return marked.size; },
    render(renderer, scene, camera) {
      if (!marked.size) return false;
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.round(size.x * scale)), h = Math.max(2, Math.round(size.y * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      const prevT = renderer.getRenderTarget(), prevO = scene.overrideMaterial, prevL = camera.layers.mask, prevB = scene.background, prevF = scene.fog;
      scene.overrideMaterial = back; scene.background = null; scene.fog = null; camera.layers.set(REAL_LAYER);
      renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(prevT); scene.overrideMaterial = prevO; scene.background = prevB; scene.fog = prevF; camera.layers.mask = prevL;
      return true;
    },
    dispose() { target.dispose(); back.dispose(); marked.clear(); },
  };
}

// The TSL side: returns { behind (vec3, what the glass shows), thickness (float) } for glassMember to use in place of its one-tap refract.
export function realGlassNodes(TSL, pass, U, ctx, o = {}) {
  const { float, vec2, vec3, uniform, normalize, dot, sqrt, max, min, clamp, select, screenUV, positionView, viewportSharedTexture, pow } = TSL;
  const { N, V, C } = ctx;
  const ior = uniform(o.ior ?? GLASS_IOR), depthFront = positionView.z.negate().toVar('rgFront');
  const backD = pass.texture.sample(screenUV).r, hasBack = backD.greaterThan(depthFront.add(0.001));
  const thick = select(hasBack, clamp(backD.sub(depthFront), 0.0, 8.0), float(0.05)).toVar('rgThick');
  const I = V.negate();
  const dir = (eta) => {
    const c = dot(N, V).toVar(), k = float(1).sub(eta.mul(eta).mul(float(1).sub(c.mul(c)))).toVar();
    const R = I.mul(eta).add(N.mul(eta.mul(c).sub(sqrt(max(k, 0))))), refl = I.sub(N.mul(dot(N, I).mul(2)));
    return { R: normalize(select(k.lessThan(0), refl, R)), tir: k.lessThan(0) };
  };
  const at = (eta) => {
    const { R, tir } = dir(eta);
    const bent = R.xy.sub(I.xy).mul(thick).div(max(depthFront, 0.35)).mul(U.strength.mul(3.0)), off = vec2(bent.x, bent.y.negate());
    const uv = clamp(screenUV.add(off), 0.002, 0.998);
    return { rgb: viewportSharedTexture(uv).rgb, tir };
  };
  // dispersion scales how far the channel IORs spread: eta = 1 / (ior + spread)
  const spread = U.dispersion.mul(0.08), etaR = float(1).div(ior.sub(spread.mul(0.5))), etaG = float(1).div(ior), etaB = float(1).div(ior.add(spread));
  const r = at(etaR), g = at(etaG), b = at(etaB);
  const lit = vec3(r.rgb.r, g.rgb.g, b.rgb.b), behind = select(g.tir, vec3(ctx.ambient), lit);
  return { behind, thickness: thick, tir: g.tir, ior };
}

/*
 * ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 * the glass's own thickness from the
 * mesh (a vertex attribute `glassT`, metres: a shell's wall or floor there, negative for a solid, its diameter; bottle.js wallThickness), so there is NO extra pass and no target: the
 * back-face pass above drew into its own half-size target and the bottle's glass then read a wrong frame copy; this path reads one mip-mapped copy of the frame
 * (three's viewportOpaqueMipTexture: One program for every bottle: every knob a uniform.
 * Per fragment, in the object's own space:
 * refraction  the view ray bent into the glass (Snell, the IOR), its path to where it leaves: through a round wall (a cylinder of this radius less the thickness: at the silhouette the
 * ray runs along the wall, the long path that makes a bottle's edge dark and green), else out of the far side (a solid stopper's chord), else across a slab (the floor, a lip)
 * absorption  Beer-Lambert over that path and the back wall: exp(-sigma x path), sigma per metre per channel from the glass colour and tint (absorbSigma) plus a little iron green
 * dispersion  the IOR per channel from the Abbe number (abbeIors: C 656 nm red, d 588 nm, F 486 nm blue); the lens bend and the slab shift scale by (n - 1), so blue bends further at the edges
 * Fresnel     exact for a dielectric (fresnelDielectric), not Schlick: what is reflected is what does not come through
 * frost       the copy's mip level (blurs what comes through) and the roughness of the reflection (bottle-draw.js), plus a little light scattered in the etched skin
 * The specular highlight and the reflections of the environment and the studio's softboxes are the material's own lighting (MeshPhysicalNodeMaterial, its ior, roughness near 0).
 */
export const IRON_SIGMA = [2.6, 1.0, 1.9];   /* per metre: soda glass's iron green, felt only through a thick base or along an edge */
/** dispersion: [n red (C line), n (d line), n blue (F line)] for an IOR and an Abbe number (n_F - n_C = (n_d - 1) / V) */
export const abbeIors = (ior = GLASS_IOR, abbe = 58) => { const d = (ior - 1) / Math.max(5, abbe); return [ior - 0.3 * d, ior, ior + 0.7 * d]; };
/** exact Fresnel reflectance of a dielectric (unpolarised), cosI the cosine at the surface */
export function fresnelDielectric(cosI, ior = GLASS_IOR) { const c = Math.min(1, Math.max(1e-4, cosI)), g = Math.sqrt(ior * ior - 1 + c * c), A = (g - c) / (g + c), B = (c * (g + c) - 1) / (c * (g - c) + 1); return 0.5 * A * A * (1 + B * B); }
/*
 * sigma per metre per channel: one 3.5 mm wall lets through the glass colour (linear) to the power 0.6 x tint^1.5; tint 0 is clear (plus the iron).
 * Round 2: the colour itself per wall (power = tint) drew an empty Bordeaux black (its middle 0, 20, 1 of 255); a real one is a deep, readable green against light
 */
export const tintPower = (tint) => 0.6 * Math.pow(Math.max(0, Math.min(1, tint)), 1.5);
export function absorbSigma(linColour, tint, ior = GLASS_IOR) { const iron = ior < 1.58 ? 1 : 0.3, k = tintPower(tint); return linColour.map((c, i) => -Math.log(Math.max(1e-4, Math.min(1, c))) * k / 0.0035 + IRON_SIGMA[i] * iron); }
/** the path through a round shell from a point on its outer face at radius R, wall t, with a refracted direction d (unit, local): the cylinder model the shader uses; solid when t >= R */
export function shellPath(R, t, p, d) {
  const Ri = Math.max(R - t, 0), a = Math.max(d[0] * d[0] + d[2] * d[2], 1e-6), b = p[0] * d[0] + p[2] * d[2], disc = b * b - a * (R * R - Ri * Ri);
  const tc = disc > 0 && Ri > 1e-5 ? (-b - Math.sqrt(disc)) / a : (-2 * b) / a, cap = t >= R ? 2 * R + t : Math.sqrt(8 * R * t) + t;
  return Math.min(cap, Math.max(0, tc));
}

export function realGlassThickNodes(TSL, U, ctx) {
  const { float, vec2, vec3, vec4, normalize, dot, sqrt, max, min, clamp, abs, exp, select, mix, smoothstep, attribute, positionLocal, normalLocal, positionWorld, positionView, cameraPosition, cameraViewMatrix,
    cameraProjectionMatrix, modelWorldMatrix, modelWorldMatrixInverse, modelScale, screenUV, refract, viewportOpaqueMipTexture } = TSL;
  const { N, V } = ctx, n = U.ior, T0a = attribute('glassT', 'float'), solid = T0a.lessThan(0), T0 = abs(T0a).toVar('rgT0');
  const Nl = normalize(normalLocal).toVar('rgNl'), Vl = normalize(modelWorldMatrixInverse.mul(vec4(cameraPosition.sub(positionWorld), 0)).xyz).toVar('rgVl');
  const d = normalize(refract(Vl.negate(), Nl, float(1).div(n))).toVar('rgD');
  const p = positionLocal, R2 = dot(p.xz, p.xz), Rr = sqrt(R2).toVar('rgR'), Ri = max(Rr.sub(T0), 0), a = max(dot(d.xz, d.xz), 1e-6), b = dot(p.xz, d.xz).toVar('rgB');
  const disc = b.mul(b).sub(a.mul(R2.sub(Ri.mul(Ri)))), tIn = b.negate().sub(sqrt(max(disc, 0))).div(a), tOut = b.mul(-2).div(a);
  const tCyl = select(disc.greaterThan(0).and(Ri.greaterThan(1e-5)), tIn, tOut), tSlab = T0.div(max(dot(d, Nl.negate()), 0.25));
  const radial = dot(Nl.xz, p.xz).div(max(Rr, 1e-5)), w = smoothstep(0.35, 0.7, radial).mul(select(b.lessThan(0), float(1), float(0)));
  const cap = select(solid, Rr.mul(2).add(T0), sqrt(Rr.mul(T0).mul(8)).add(T0));
  const L = clamp(mix(tSlab, tCyl, w), 0, cap).toVar('rgL'), path = L.add(select(solid, float(0), T0)).mul(modelScale.x).toVar('rgPath');
  const Tr = exp(U.sigma.mul(path).negate()).toVar('rgTr');
  const c = clamp(abs(dot(N, V)), 1e-3, 1).toVar('rgC'), g = sqrt(n.mul(n).sub(1).add(c.mul(c))), A = g.sub(c).div(g.add(c)), B = c.mul(g.add(c)).sub(1).div(c.mul(g.sub(c)).add(1));
  const F = clamp(A.mul(A).mul(0.5).mul(B.mul(B).add(1)), 0, 1).toVar('rgF');
  /* where the ray leaves: the entry point moved along the bent ray by its path (view space), on the screen; then the vessel's lens bend (its curvature), per channel */
  const dV = normalize(cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(d, 0))).xyz), q = cameraProjectionMatrix.mul(vec4(positionView.add(dV.sub(V.negate()).mul(L.mul(modelScale.x))), 1));
  const uvExit = vec2(q.x.div(q.w).mul(0.5).add(0.5), q.y.div(q.w).mul(-0.5).add(0.5)), shift = uvExit.sub(screenUV).toVar('rgShift');
  const lens = vec2(N.x, N.y.negate()).mul(U.strength.mul(0.5).mul(mix(float(0.35), float(1), c))).div(max(positionView.z.negate(), 0.35)).toVar('rgLens');
  const dn = n.sub(1).div(max(U.abbe, 5)), k = (m) => float(1).add(dn.mul(m).mul(U.fringe).div(max(n.sub(1), 0.05)));
  /*
 * the level must be set on the tap (sample() drops a second argument), else the GPU picks the mip by the bent uv's own rate of change, which
 * is high across a curved wall, and everything seen through the glass blurs
 */
  /* up to 1.5 mip levels more where the bend is strong (a thick base, the edges), crisp elsewhere */
  const level = U.frost.mul(6).add(smoothstep(0.006, 0.04, shift.add(lens).length()).mul(1.5)), tap = (kk) => viewportOpaqueMipTexture(clamp(screenUV.add(shift.add(lens).mul(kk)), 0.002, 0.998)).level(level).rgb;
  const behind = vec3(tap(k(-0.3)).r, tap(float(1)).g, tap(k(0.7)).b);
  const through = behind.mul(Tr).mul(float(1).sub(F)).add(vec3(U.ambient).mul(U.frost.mul(0.1)).mul(float(1).sub(F))).toVar('rgThrough');
  return { through, F, Tr, path, behind };
}
