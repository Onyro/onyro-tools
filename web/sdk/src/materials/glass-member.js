// Glass and translucent flesh for brush members. ONE material any member can take: it rewrites a member's node material in place, reading the member's own colour (its gradient ramp) as what the glass lets through, so the deep foot of a ramp is dark stained glass and its pale tips nearly clear. const g = glassMember(THREE, TSL, mat, { tier, colour, thickness, tip, sunDir, sunColour }) mat: a MeshStandardNodeMaterial already set up by its member (colorNode, emissiveNode, normalNode) g.attach(mesh) the mesh draws after the opaque scene (renderOrder GLASS_ORDER): the refract tiers read the frame drawn so far g.set({ clarity, absorb, strength, dispersion, rim, sun, glow, sunDir, sunColour, ambient }) live dials: uniform writes, no rebuild real: { pass, ior } OPTION: refraction through the object's own thickness (real-glass.js); omitted, nothing below changes real: { thick: true, ior, abbe, sigma, frost, fringe } OPTION: the mesh's own thickness attribute (glassT), no pass; returns tier 'thick', set() takes those keys glassTier('phone' | 'desktop' | 'high') the device tier's glass tier What each part does (view space, per fragment): thickness o.thickness (0..1, a node: 1 a solid body, 0.1 a thin tentacle), longest where the surface faces the eye, short at the silhouette: the path light takes through it colour Beer's law with the member's colour (its hue, brightest channel 1) as the transmittance of one unit of path: pow(hue, path * absorb). Thin parts pass light nearly clear, thick parts stain it deep fresnel Schlick at the surface (glass F0 0.04) plus a soft rim in the ramp's pale colour, so the outline reads in any light glow light caught inside the flesh, strongest where it is thinnest (toward the top of a bell, along a tentacle), in the ramp's paler colour: the body reads lit from within sun light from behind coming through (o.sunDir, world space, towards the light): a forward lobe and a wrapped back face, both stained by the path, strongest in thin parts refraction the refract tiers read the frame drawn so far (three's shared viewport copy: one framebuffer copy a frame however many glass members draw) at a point bent along the normal by the thickness; refract-hd splits red, green and blue a little (three taps). The copy is linear HDR (r186 draws into its own framebuffer target), so it goes straight into the light. Tiers (one shader each; a tier change rebuilds once): solid the member's own look plus the fresnel rim: the far rung, cards, a fallback translucent light through the flesh (o.ambient: the light around it, standing in for what is behind) and the sun through thin parts, no frame copy (phone) refract plus refraction of what is behind, one tap (desktop) refract-hd plus chromatic dispersion, three taps (high) Members draw opaque (depth written, no sorting) after the opaque scene, so thousands of instances cost one copy and no blending; glass behind glass shows the scene behind both.

import { realGlassNodes, realGlassThickNodes } from './real-glass.js';

export const GLASS_TIERS = ['solid', 'translucent', 'refract', 'refract-hd'];
export const GLASS_ORDER = 60;
const DEVICE = { phone: 'translucent', desktop: 'refract', high: 'refract-hd' };
export const glassTier = (device) => DEVICE[device] ?? 'refract';

export function glassMember(THREE, TSL, mat, o = {}) {
  const tier = GLASS_TIERS.includes(o.tier) ? o.tier : 'refract';
  const { float, vec2, vec3, vec4, uniform, normalize, abs, dot, pow, mix, max, clamp, smoothstep, positionView, normalView, cameraViewMatrix, screenUV, viewportSharedTexture, nodeObject } = TSL;
  const U = {
    clarity: uniform(o.clarity ?? 0.94), absorb: uniform(o.absorb ?? 1.1), strength: uniform(o.strength ?? 0.3), glow: uniform(o.glow ?? 0.32), dispersion: uniform(o.dispersion ?? 0.35),
    rim: uniform(o.rim ?? 0.5), sun: uniform(o.sun ?? 1.2), sunDir: uniform(new THREE.Vector3(...(o.sunDir ?? [0, 0.4, -1])).normalize()), sunColour: uniform(new THREE.Color(o.sunColour ?? '#fff1e0')),
    ambient: uniform(new THREE.Color(o.ambient ?? '#8a8f99')),
  };
  const C = nodeObject(o.colour ?? mat.colorNode ?? vec3(0.5)), keep = nodeObject(mat.emissiveNode ?? vec3(0)), thick = nodeObject(o.thickness ?? float(1)), tip = nodeObject(o.tip ?? float(0));
  const N = normalize(nodeObject(mat.normalNode ?? normalView)).toVar('gN'), V = normalize(positionView.negate()).toVar('gV'), ndv = abs(dot(N, V)).toVar('gNdv');
  const fres = float(0.04).add(float(0.96).mul(pow(float(1).sub(ndv), 5))).toVar('gF');
  const path = clamp(thick, 0.02, 2).mul(mix(float(0.35), float(1), ndv)).toVar('gPath');
  const Cc = clamp(C, 0.002, 1), Ct = Cc.div(max(max(Cc.x, Cc.y), max(Cc.z, 0.05))).toVar('gC'), trans = pow(Ct, vec3(path.mul(U.absorb))).toVar('gT');
  const pale = mix(Ct, vec3(1, 1, 1), 0.55), rimK = pow(float(1).sub(ndv), 2.5).mul(U.rim);
  const rimOut = pale.mul(rimK.mul(float(0.35).add(tip.mul(0.65))));
  if (tier === 'solid') {
    if (o.colour) mat.colorNode = C;
    mat.emissiveNode = keep.add(rimOut);
    mat.roughness = Math.min(mat.roughness ?? 0.5, 0.35);
  } else {
    // the sun through it: a forward lobe (the light straight behind) and a wrapped back face, stained by the path; thin parts (low path) glow the most
    const L = normalize(cameraViewMatrix.mul(vec4(U.sunDir, 0)).xyz), fwd = pow(clamp(dot(L, V.negate()), 0, 1), 6), back = clamp(dot(N.negate(), L).mul(0.5).add(0.5), 0, 1).mul(0.3);
    const sunIn = vec3(U.sunColour).mul(U.sun).mul(trans).mul(fwd.mul(1.4).add(back)).mul(float(1).sub(smoothstep(0.3, 1.4, path).mul(0.6)));
    let behind, rg = null;
    if (o.real?.thick) {
      /*
 * THICK REAL GLASS (real-glass.js realGlassThickNodes): the mesh carries its own thickness (attribute glassT), the path, the
 * absorption, the dispersion and the exact Fresnel come from it, and nothing else is added: no inner glow, no sun lobe, no rim (they made a thick stopper and a heavy base milky).
 * fringe draws the Abbe split larger (the bottles use 8): the lens bend is a screen-space stand-in a few pixels long, so the physical 1 to 3 % split would read as none. The material's own lighting is the reflection.
 */
      const R = o.real; Object.assign(U, { ior: uniform(R.ior ?? 1.5), abbe: uniform(R.abbe ?? 58), sigma: uniform(new THREE.Vector3(...(R.sigma ?? [10, 10, 10]))), frost: uniform(R.frost ?? 0), fringe: uniform(R.fringe ?? 4) });
      const T = realGlassThickNodes(TSL, U, { N, V });
      mat.colorNode = vec3(0); mat.emissiveNode = T.through;
      mat.opacityNode = clamp(float(1).sub(dot(T.Tr, vec3(0.2126, 0.7152, 0.0722)).mul(float(1).sub(T.F))), 0, 1);   
      mat.outputNode = vec4(TSL.output.rgb, 1);
      mat.name = (mat.name || 'member') + '-glass-thick'; mat.needsUpdate = true;
      const set = (p = {}) => { for (const k of ['strength', 'ior', 'abbe', 'frost', 'fringe']) if (p[k] != null) U[k].value = p[k]; if (p.sigma) U.sigma.value.set(...p.sigma); if (p.ambient) U.ambient.value.set(p.ambient); };
      return { tier: 'thick', opts: o, uniforms: U, set, nodes: T, renderOrder: GLASS_ORDER, attach(mesh) { mesh.renderOrder = Math.max(mesh.renderOrder ?? 0, GLASS_ORDER); return mesh; } };
    }
    if (tier === 'translucent') behind = vec3(U.ambient);
    else if (o.real?.pass) {
      // real glass: the object's own thickness from its back faces, Snell with an IOR per channel, total internal reflection falls back to the ambient
      rg = realGlassNodes(TSL, o.real.pass, U, { N, V, ambient: U.ambient }, { ior: o.real.ior });
      behind = rg.behind;
    } else {
      const k = U.strength.mul(path).div(max(positionView.z.negate(), 0.35)), off = vec2(N.x, N.y.negate()).mul(k);
      const at = (m) => viewportSharedTexture(clamp(screenUV.add(off.mul(m)), 0.002, 0.998)).rgb;
      behind = tier === 'refract-hd' ? vec3(at(float(1).sub(U.dispersion.mul(0.5))).r, at(float(1)).g, at(float(1).add(U.dispersion)).b) : at(float(1));
    }
    const transR = rg ? pow(Ct, vec3(clamp(rg.thickness, 0.02, 4).mul(U.absorb))) : trans, through = behind.mul(transR).mul(float(1).sub(fres)).mul(U.clarity);
    // next to no diffuse (a lit body read as glazed ceramic), the inner glow climbing to the thin top, a broader specular so the softboxes do not print as white squares
    const thin = clamp(float(1).sub(thick), 0, 1), glowIn = mix(Ct, pale, 0.15).mul(U.glow).mul(thin.mul(thin)).mul(float(0.45).add(ndv.mul(0.55)));
    mat.colorNode = C.mul(float(1).sub(U.clarity)).mul(0.6);
    mat.emissiveNode = keep.mul(float(1).sub(U.clarity.mul(0.6))).add(through).add(sunIn).add(glowIn).add(rimOut);
    mat.roughness = 0.34; mat.metalness = 0;
  }
  mat.name = (mat.name || 'member') + '-glass-' + tier; mat.needsUpdate = true;
  const set = (p = {}) => { for (const k of ['clarity', 'absorb', 'strength', 'dispersion', 'rim', 'sun', 'glow']) if (p[k] != null) U[k].value = p[k]; if (p.sunDir) U.sunDir.value.set(...p.sunDir).normalize(); if (p.sunColour) U.sunColour.value.set(p.sunColour); if (p.ambient) U.ambient.value.set(p.ambient); };
  return { tier, opts: o, uniforms: U, set, renderOrder: tier.startsWith('refract') ? GLASS_ORDER : null, attach(mesh) { if (tier.startsWith('refract')) mesh.renderOrder = Math.max(mesh.renderOrder ?? 0, GLASS_ORDER); return mesh; } };
}
