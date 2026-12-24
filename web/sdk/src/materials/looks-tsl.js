// looks-tsl.js: draws the looks of looks.js as MeshPhysicalNodeMaterial graphs. ONE shader per type: every knob and colour is a uniform, so a slider or a switch to another look of the same type (volcanic <-> fracture) builds no new pipeline; patterns are the Field contract's noises (field.noise.fractal, voronoi, curl: deterministic PCG, runtime Loop over octaves); relief is a bump from three evaluations of the height in object space (finite differences on a frame built from the normal: no uv, no tangents, no screen-derivative blocks); the utility blocks (utility-nodes.js: Fresnel, Curvature, Irradiance / AO, Anisotropy) give the masks. const h = createLook({ THREE, TSL }, 'volcanic', { glow: 2 }) h.material, h.U (uniforms by knob / colour name), h.set(values), h.setLook(id) -> { rebuild } h.type, h.id; material.userData.look = h, material.userData.lensClass = 'look' Space: positionLocal (a 1 m sphere reads as the reference; `scale`/`cells`/... knobs size the pattern). Time: TSL time (the animated filters).
import { lookById, lookDefaults } from './looks.js';
import { fresnelNode, anisotropyNode, colorUniform, setU } from './utility-nodes.js';
import { fieldNode } from '../fields/field-tsl.js';
import { createMembraneMaterials } from './blocks/membrane.js';   /* the membrane looks (looks.js MEMBRANE_LOOKS) are its Solid level */
import '../fields/contract.js';   /* registers the noises (fractal, voronoi, curl) */

const FR = 'field.noise.fractal@1', VOR = 'field.noise.voronoi@1', CURL = 'field.noise.curl@1';

function ctx(env, U) {
  const T = env.TSL, { float, vec3, mix, smoothstep, normalize, cross, abs, step } = T;
  const fields = [];
  const F = (ref, p, params = {}) => { const f = fieldNode({ field: ref, params }, { p }); fields.push(f); return f.node; };
  /** a colour ramp: stops [[pos, colour node]...] ascending; smooth between neighbours */
  const ramp = (t, stops) => { let c = stops[0][1]; for (let i = 1; i < stops.length; i++) c = mix(c, stops[i][1], smoothstep(float(stops[i - 1][0]), float(stops[i][0]), t)); return c; };
  /** bump: hOf(dp) is the height (metres x amp) at positionLocal + dp; three evaluations on a frame from the local normal; the result is a view-space normal */
  const bump = (hOf, amp, eps = 0.003) => {
    const n = normalize(T.normalLocal).toVar('lkN'), up = mix(vec3(0, 1, 0), vec3(1, 0, 0), step(0.95, abs(n.y)));
    const t = normalize(cross(up, n)).toVar('lkT'), b = cross(n, t).toVar('lkB');
    const h0 = float(hOf(vec3(0, 0, 0))).toVar('lkH0'), ht = float(hOf(t.mul(eps))), hb = float(hOf(b.mul(eps)));
    const g = t.mul(ht.sub(h0)).add(b.mul(hb.sub(h0))).div(eps);
    return { normal: T.transformNormalToView(normalize(n.sub(g.mul(amp)))), h: h0 };
  };
  const cosPal = (h) => vec3(0.5).add(vec3(0.5).mul(T.cos(vec3(h).add(vec3(0, 0.33, 0.67)).mul(6.2832))));
  return { T, U, F, fields, ramp, bump, cosPal, p: T.positionLocal };
}

const BUILD = {
  pearlescent({ T, U, F, cosPal, p }, m) {
    // the thin film alone is faint on a 4 % dielectric, so the overtone is also in the body colour (the Redshift pearl-paint way): a hue that turns with the facing angle and the cloud, pink -> lilac -> a green-gold glint at the rim
    const { float, mix, smoothstep } = T, q = p.mul(U.scale);
    const fr = fresnelNode(T, { power: 1.6 });
    const cloud = smoothstep(0.3, 0.7, F(FR, q, { frequency: 1.4, octaves: 4 })).toVar('pzCloud');
    const flake = smoothstep(0.6, 0.78, F(FR, q, { frequency: 70, octaves: 2, seed: 5 })).mul(U.flakes).toVar('pzFlake');
    const heart = smoothstep(0.0, 0.5, fr.mask.add(cloud.sub(0.5).mul(0.25))).toVar('pzHeart');
    const body = mix(U.core, U.rim, heart);
    const over = cosPal(fr.mask.mul(0.55).add(cloud.mul(0.18)).add(0.78)).toVar('pzOver');
    const tinted = mix(body, body.mul(over).mul(1.7), U.shift.mul(0.42).mul(smoothstep(0.05, 0.6, fr.mask)));
    m.colorNode = tinted.mul(0.6).add(flake.mul(0.05).mul(over));
    m.roughnessNode = U.softness.mul(mix(float(1), float(0.55), flake)); m.metalnessNode = float(0.04);
    m.iridescenceNode = U.shift; m.iridescenceIORNode = float(1.36); m.iridescenceThicknessNode = mix(float(380), float(720), cloud);
    m.sheenNode = U.sheen.mul(0.45); m.sheenRoughnessNode = float(0.4);
    m.clearcoatNode = float(1); m.clearcoatRoughnessNode = float(0.035);
  },
  agate({ T, U, F, p }, m) {
    // the bands have depth. Three layers of the same band field read along the refracted view ray (parallax inside the stone): the surface layer milky, the deeper ones darker and softer, so the bands sit under a polished skin; light glows through it (MeshSSSNodeMaterial thickness term) and the transmission keeps the stone clear where the bands are thin
    const { float, mix, smoothstep, sin, pow, normalize, vec4 } = T, q = p.mul(U.scale);
    const Vw = normalize(T.cameraPosition.sub(T.positionWorld)), Vl = normalize(T.modelWorldMatrixInverse.mul(vec4(Vw, 0)).xyz).toVar('agV');
    const N = normalize(T.normalLocal), R = normalize(Vl.sub(N.mul(0.64))).toVar('agR');   /* the view ray bent into the stone (ior ~1.56) */
    const layer = (depth, sharp) => {
      const qq = q.sub(R.mul(depth));
      const w = smoothstep(0.3, 0.7, F(FR, qq, { frequency: 0.9, octaves: 4 })), w2 = smoothstep(0.3, 0.7, F(FR, qq, { frequency: 4, octaves: 2, seed: 7 }));
      const coord = qq.y.add(qq.x.mul(0.15)).add(w.sub(0.5).mul(U.warp).mul(1.6)).add(w2.sub(0.5).mul(0.03));
      const band = sin(coord.mul(U.bands).mul(7)).mul(0.5).add(0.5), fine = pow(sin(coord.mul(U.bands).mul(37)).mul(0.5).add(0.5), float(12)).mul(0.45);
      return { milky: pow(band, float(sharp)).mul(0.65).add(fine.mul(6 / sharp / 2)).clamp(0, 1), dark: smoothstep(0.5, 0.9, w).mul(0.55).add(float(1).sub(band).mul(0.45)), w2 };
    };
    const L0 = layer(0.02, 6), L1 = layer(0.16, 3), L2 = layer(0.38, 1.5);   /* deeper layers softer: the bands blur with depth */
    const milky = L0.milky.mul(0.18).add(L1.milky.mul(0.45)).add(L2.milky.mul(0.4)).clamp(0, 1).toVar('agMilk');
    const dark = L1.dark.mul(0.5).add(L2.dark.mul(0.5)).toVar('agDark');
    m.colorNode = mix(mix(U.mid, U.deep, dark), U.pale, milky.mul(0.7)).mul(0.85);
    m.transmissionNode = U.translucency.mul(float(1).sub(milky.mul(0.5))); m.thicknessNode = float(0.9); m.iorNode = float(1.56);
    m.attenuationColorNode = U.tint; m.attenuationDistanceNode = float(0.45);
    m.thicknessColorNode = mix(U.tint, U.pale, milky.mul(0.5)).mul(U.translucency).mul(float(1).sub(dark.mul(0.6)));
    m.thicknessDistortionNode = float(0.25); m.thicknessAmbientNode = float(0.02); m.thicknessAttenuationNode = float(0.9); m.thicknessPowerNode = float(3); m.thicknessScaleNode = float(5);
    m.roughnessNode = float(0.06).add(L0.w2.mul(0.08)); m.clearcoatNode = float(0.8); m.clearcoatRoughnessNode = float(0.03);
    m.transmission = 1;
  },
  heatTint({ T, U, F, ramp, p }, m) {
    const { float, mix, normalize } = T;
    const nz = F(FR, p, { frequency: 2.2, octaves: 4 }).toVar('htN'), ny = normalize(T.normalLocal).y;
    const t = float(0.5).sub(ny.mul(0.5).mul(U.spread)).add(U.tint.mul(0.4)).add(nz.sub(0.5).mul(0.16)).toVar('htT');
    m.colorNode = ramp(t, [[0.36, U.silver], [0.45, U.straw], [0.52, U.bronze], [0.61, U.violet], [0.74, U.blue], [0.95, U.ice]]);
    m.metalnessNode = float(1); m.roughnessNode = mix(float(0.42), float(0.07), U.polish).add(nz.sub(0.5).mul(0.06));
    m.anisotropyNode = anisotropyNode(T, { strength: U.brushed }).node; m.anisotropy = 1;
  },
  cracks({ T, U, F, bump, p }, m) {
    const { float, mix, smoothstep, vec3 } = T;
    const warp = F(CURL, p, { frequency: 0.9 }).mul(0.18).toVar('ckWarp');
    const vorAt = (d) => F(VOR, p.add(d).add(warp).mul(U.cells.mul(2.4)), {});
    const fineAt = (d) => F(FR, p.add(d), { frequency: 14, octaves: 3, seed: 3 });
    const heightAt = (d) => { const v = vorAt(d); return smoothstep(0, 0.22, v.y.sub(v.x)).mul(0.7).add(fineAt(d).mul(0.3)); };
    const B = bump(heightAt, U.relief.mul(0.035));
    const v0 = vorAt(vec3(0, 0, 0)), edge = v0.y.sub(v0.x).toVar('ckEdge'), rnd = v0.z;
    const crack = float(1).sub(smoothstep(0, U.width.mul(0.11), edge)).toVar('ckCrack'), core = float(1).sub(smoothstep(0, U.width.mul(0.022), edge));
    const heat = smoothstep(0.3, 0.7, F(FR, p, { frequency: 1.4, octaves: 3, seed: 21 })).mul(0.85).add(0.15).toVar('ckHeat');
    const fine = fineAt(vec3(0, 0, 0));
    const crust = mix(U.crust, U.crust2, smoothstep(0.35, 0.7, fine).mul(rnd.mul(0.6).add(0.4))).mul(mix(float(0.45), float(1), smoothstep(0, 0.12, edge)));
    m.colorNode = mix(crust, U.hot.mul(0.25), crack); m.normalNode = B.normal;
    m.emissiveNode = U.hot.mul(crack).mul(1.6).add(U.core.mul(core).mul(heat).mul(1.8)).mul(heat).mul(U.glow);
    m.roughnessNode = mix(mix(float(0.92), float(0.22), U.gloss), float(0.5), crack); m.metalnessNode = float(0);
    m.clearcoatNode = U.gloss.mul(0.8); m.clearcoatRoughnessNode = float(0.06);
  },
  holoGlass({ T, U, bump, ramp }, m) {
    // on the ring stack member (recipes/ring-stack.js) the rings are real geometry and ringBump is 0; on any other surface the rings are a bump. Colour by facing: lime through the faces, cyan, then blue-violet at the bevels and rims (iridescent), clear glass by transmission
    const { float, mix, smoothstep, fract, normalize, abs } = T;
    const ringAt = (d) => { const f = fract(normalize(T.positionLocal.add(d)).y.mul(0.5).add(0.5).mul(U.rings)); return smoothstep(0, 0.16, f).mul(float(1).sub(smoothstep(0.8, 1, f))); };
    const B = bump(ringAt, U.bevel.mul(0.05).mul(U.ringBump), 0.004), fr = fresnelNode(T, { power: 1.3 });
    const wall = float(1).sub(abs(normalize(T.normalLocal).y)).mul(float(1).sub(U.ringBump));   /* on the ring stack the ring walls and bevels turn to the rim colours */
    const ledge = float(1).sub(B.h).mul(U.ringBump).toVar('hgLedge'), e = fr.mask.add(ledge.mul(0.6)).add(wall.mul(0.25)).clamp(0, 1).toVar('hgE');
    m.colorNode = ramp(e, [[0.15, U.face], [0.5, U.mid], [0.85, U.edge]]); m.normalNode = B.normal;
    m.transmissionNode = U.clarity; m.thicknessNode = float(0.5); m.iorNode = float(1.5); m.attenuationColorNode = U.face; m.attenuationDistanceNode = float(0.25);
    m.roughnessNode = float(0.03); m.metalnessNode = float(0);
    m.iridescenceNode = U.shift; m.iridescenceIORNode = float(1.8); m.iridescenceThicknessNode = mix(float(320), float(880), e);
    m.emissiveNode = U.edge.mul(smoothstep(0.6, 1, e)).mul(0.1); m.clearcoatNode = float(1); m.clearcoatRoughnessNode = float(0.02);
    m.transmission = 1;
  },
  alien({ T, U, F, ramp, bump, p }, m) {
    // fibrous, not noodles. A slow curl flow gives each point a direction along the skin; the fibre noise is sampled with the coordinate along that direction squashed (anisotropic, like Loom's flow field), so its ridges run as fine strands that swirl with the flow; folds underneath at a larger scale; cyan veins sit in the deep creases between folds. Darker base
    const { float, mix, smoothstep, abs, normalize, cross, dot, vec3 } = T;
    const q0 = p.mul(1.6).toVar('alQ'), warp = F(CURL, q0, { frequency: 0.6 }).toVar('alWarp');
    const n = normalize(T.normalLocal), dir = normalize(cross(n, normalize(warp.add(vec3(0.001, 0, 0))))).toVar('alDir');   /* flow along the skin */
    const fib = (q) => q.sub(dir.mul(dot(q, dir).mul(0.88)));   /* squash along the flow: strands run with it */
    const hAt = (d) => { const q = q0.add(d.mul(1.6)).add(warp.mul(U.swirl.mul(0.3)));
      return F(FR, q, { frequency: 1.9, octaves: 4, type: 'ridged' }).mul(0.55).add(F(FR, fib(q), { frequency: 11, octaves: 3, type: 'ridged', seed: 3 }).mul(0.45)); };
    const B = bump(hAt, U.relief.mul(0.03), 0.0018), h = smoothstep(0.25, 0.95, B.h).toVar('alH');
    const crease = float(1).sub(smoothstep(0.08, 0.3, h)).toVar('alCrease');
    const v = F(FR, fib(q0.add(warp.mul(U.swirl.mul(0.3)))), { frequency: 3.4, octaves: 3, seed: 11 });
    const vein = float(1).sub(smoothstep(0, float(0.006).add(U.veins.mul(0.03)), abs(v.sub(0.5)))).mul(crease).mul(smoothstep(0, 0.05, U.veins)).toVar('alVein');
    m.colorNode = mix(ramp(h, [[0.05, U.deep], [0.45, U.skin], [0.98, U.tips]]), U.vein.mul(0.45), vein); m.normalNode = B.normal;
    m.emissiveNode = U.vein.mul(vein).mul(U.glow).mul(0.9);
    m.roughnessNode = mix(float(0.78), float(0.5), h); m.metalnessNode = float(0); m.sheenNode = U.tips.mul(0.1); m.sheenRoughnessNode = float(0.4);
  },
  chromatic({ T, U, F, cosPal, p }, m) {
    const { float, mix } = T, fr = fresnelNode(T, { power: U.angle });
    const hue = fr.mask.mul(U.dispersion).add(U.spectrum).add(F(FR, p, { frequency: 1.5, octaves: 3 }).sub(0.5).mul(0.6)).toVar('chHue');
    const spec = cosPal(hue);
    m.colorNode = mix(U.base, spec, fr.mask.mul(U.intensity).clamp(0, 1)); m.metalnessNode = float(0.85); m.roughnessNode = float(0.12);
    m.emissiveNode = spec.mul(fr.mask).mul(U.intensity).mul(0.12);
    m.iridescenceNode = float(1); m.iridescenceIORNode = float(1.6); m.iridescenceThicknessNode = mix(float(200), float(900), hue.fract());
    m.clearcoatNode = float(1); m.clearcoatRoughnessNode = float(0.03);
  },
  liquidMetal({ T, U, F, bump }, m) {
    const { float, mix, vec3 } = T, freq = mix(float(3.4), float(1.1), U.viscosity), drift = vec3(0, T.time.mul(U.flow).mul(0.25), T.time.mul(U.flow).mul(0.1));
    const B = bump((d) => F(FR, T.positionLocal.add(d).mul(freq).add(drift), { octaves: 3 }), U.ripples.mul(0.035), 0.004);
    m.colorNode = U.metal; m.normalNode = B.normal; m.metalnessNode = float(1); m.roughnessNode = mix(float(0.35), float(0.015), U.reflectivity);
  },
  mineral({ T, U, F, ramp, bump, p }, m) {
    const { float, mix, smoothstep, fract, length, vec3, dot } = T;
    const w = smoothstep(0.3, 0.7, F(FR, p, { frequency: 1.1, octaves: 5 })).toVar('mnW');
    const coord = p.y.mul(0.8).add(length(p.xz).mul(0.45)).add(w.sub(0.5).mul(U.distortion)).mul(U.strata.mul(3.2)).toVar('mnC');
    const f = fract(coord), s = mix(float(0.45), float(0.04), U.thickness);
    const col = ramp(f, [[0.1, U.a], [0.1 + 0.25, U.b], [0.6, U.c], [0.85, U.d]]).toVar('mnCol');
    const grey = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722)));
    const B = bump((d) => smoothstep(float(0.5).sub(s), float(0.5).add(s), fract(T.positionLocal.add(d).y.mul(0.8).add(length(T.positionLocal.add(d).xz).mul(0.45)).add(w.sub(0.5).mul(U.distortion)).mul(U.strata.mul(3.2)))), float(0.004));
    m.colorNode = mix(grey, col, U.bands); m.normalNode = B.normal; m.roughnessNode = float(0.22).add(smoothstep(0.55, 0.9, f).mul(0.3)); m.metalnessNode = float(0);
    m.clearcoatNode = float(0.8); m.clearcoatRoughnessNode = float(0.05);
  },
  frosted({ T, U, F, bump }, m) {
    const { float, mix } = T;
    const B = bump((d) => F(FR, T.positionLocal.add(d), { frequency: 38, octaves: 3 }), U.microtexture.mul(0.0025), 0.002);
    m.colorNode = U.glass; m.normalNode = B.normal; m.transmissionNode = U.clarity; m.thicknessNode = float(0.3).add(U.blur.mul(0.8)); m.iorNode = float(1.5);
    m.roughnessNode = float(0.06).add(U.frost.mul(0.5)).add(B.h.sub(0.5).mul(0.12).mul(U.microtexture)); m.metalnessNode = float(0);
    m.attenuationColorNode = U.glass; m.attenuationDistanceNode = float(2);
    m.transmission = 1;
  },
  opal({ T, U, F, cosPal, p }, m) {
    const { float, mix, smoothstep } = T, fr = fresnelNode(T, { power: 2 });
    const v = F(VOR, p.mul(U.scale.mul(5)), {}), hue = v.z.add(fr.cos.mul(0.7)).toVar('opHue');
    const patch = smoothstep(0.02, 0.2, v.y.sub(v.x)).mul(F(FR, p.mul(U.scale), { frequency: 3, octaves: 3 }).mul(1.4)).clamp(0, 1);
    const fire = cosPal(hue).mul(patch).mul(U.fire).toVar('opFire');
    m.colorNode = mix(U.body, fire, float(0.22).mul(U.fire).clamp(0, 1)); m.emissiveNode = fire.mul(float(1).sub(fr.mask.mul(0.6))).mul(0.18);
    m.transmissionNode = float(1).sub(U.milk.mul(0.75)); m.thicknessNode = float(0.7); m.iorNode = float(1.45); m.attenuationColorNode = U.sheen; m.attenuationDistanceNode = float(0.8);
    m.iridescenceNode = U.shift; m.iridescenceIORNode = float(1.4); m.iridescenceThicknessNode = mix(float(250), float(700), v.z);
    m.sheenNode = U.sheen.mul(0.5); m.sheenRoughnessNode = float(0.3); m.roughnessNode = float(0.14); m.metalnessNode = float(0);
    m.transmission = 1;
  },
  biolum({ T, U, F, bump, p }, m) {
    const { float, mix, smoothstep, sin, length, vec3 } = T;
    const vAt = (d) => F(FR, T.positionLocal.add(d).mul(U.veins.mul(1.6)), { frequency: 1.6, octaves: 4, type: 'ridged' });
    const B = bump(vAt, float(0.012), 0.003);
    const vein = smoothstep(float(0.92).sub(U.width.mul(0.2)), float(0.97), B.h).toVar('blVein');
    const pulse = sin(T.time.mul(U.pulse).mul(3).sub(length(p).mul(5)).add(B.h.mul(8))).mul(0.35).add(0.65);
    m.colorNode = mix(U.skin, U.vein.mul(0.35), vein); m.normalNode = B.normal; m.emissiveNode = U.vein.mul(vein).mul(U.glow).mul(pulse).mul(2.2);
    m.roughnessNode = float(0.38); m.metalnessNode = float(0); m.clearcoatNode = float(0.7); m.clearcoatRoughnessNode = float(0.08);
    void vec3;
  },
  innerFlow({ T, U, F, p }, m) {
    const { float, mix, smoothstep, vec3, normalize } = T, fr = fresnelNode(T, { power: 2 });
    const V = normalize(T.cameraPosition.sub(T.positionWorld)), down = vec3(0, T.time.mul(U.speed).negate(), 0);
    const layer = (depth, seed) => { const q = p.sub(V.mul(depth)).mul(U.density.mul(1.4)).add(down); const c = F(CURL, q.mul(0.6), { frequency: 1, seed }).mul(U.turbulence.mul(0.35));
      return smoothstep(0.48, 0.66, F(FR, q.add(c), { frequency: 1.3, octaves: 4, seed })); };
    const a = layer(0.18, 1), b = layer(0.5, 2), hue = smoothstep(0.35, 0.65, F(FR, p.mul(0.8), { frequency: 1, octaves: 2, seed: 9 }));
    const glow = mix(U.cool, U.warm, hue).mul(a.add(b.mul(0.6))).mul(float(1).sub(fr.mask.mul(0.7))).mul(U.glow).mul(1.4);
    m.colorNode = U.glass; m.emissiveNode = glow; m.transmissionNode = float(0.92); m.thicknessNode = float(0.8); m.iorNode = float(1.4);
    m.roughnessNode = float(0.04); m.metalnessNode = float(0); m.clearcoatNode = float(1); m.clearcoatRoughnessNode = float(0.02);
    m.transmission = 1;
  },
  signal({ T, U, F, bump, p }, m) {
    const { float, mix, smoothstep, fract, length, vec3 } = T;
    const chAt = (d) => { const v = F(VOR, T.positionLocal.add(d).mul(3.2), {}); return smoothstep(0, float(0.02).add(U.width.mul(0.07)), v.y.sub(v.x)); };
    const B = bump(chAt, float(0.006), 0.003), ch = float(1).sub(B.h).toVar('sgCh');
    const d = length(p.sub(vec3(0, 1, 0))), wave = fract(d.mul(U.spacing).mul(0.5).sub(T.time.mul(U.speed).mul(0.5)));
    const pulse = smoothstep(0.8, 0.97, wave).mul(float(1).sub(smoothstep(0.97, 1, wave))).mul(ch);
    m.colorNode = mix(U.base, U.channel, ch); m.normalNode = B.normal; m.emissiveNode = U.signal.mul(pulse.mul(U.glow).mul(2.5).add(ch.mul(0.06)));
    m.roughnessNode = mix(float(0.45), float(0.25), ch); m.metalnessNode = float(0.3);
  },
  brushed({ T, U, F, p }, m) {
    const { float, mix, vec3 } = T, A = anisotropyNode(T, { strength: U.strength, rotation: U.direction });
    const grain = F(FR, p.mul(vec3(3, 220, 3)), { frequency: 1, octaves: 3 }).toVar('brG');
    m.colorNode = U.metal.mul(float(1).sub(grain.sub(0.3).mul(0.25).mul(U.grain))); m.metalnessNode = float(1);
    m.roughnessNode = mix(float(0.45), float(0.12), U.polish).add(grain.sub(0.5).mul(0.12).mul(U.grain)); m.anisotropyNode = A.node; m.anisotropy = 1;
  },
};
/** hidden per-look numbers that are not one of the four knobs (the crack look's gloss: volcanic 0, fracture 1) */
const FIXED = { volcanic: { gloss: 0 }, fracture: { gloss: 1 }, 'holographic-glass': { ringBump: 1 } };
/** types drawn with three's MeshSSSNodeMaterial (light glows through the thickness): the agate */
const SSS = new Set(['agate']);

export function createLook(env, id, values = {}) {
  const def = lookById[id]; if (!def) throw new Error('unknown look ' + id);
  if (def.type === 'membrane') return membraneLook(env, def, values);
  const { THREE, TSL: T } = env, U = {};
  for (const [k, v] of Object.entries(def.knobs)) U[k] = T.uniform(v[0]);
  for (const [k, hex] of Object.entries(def.colors)) U[k] = colorUniform(T, hex);
  for (const [k, v] of Object.entries(FIXED[id] ?? {})) U[k] = T.uniform(v);
  if (def.type === 'cracks') U.gloss ??= T.uniform(0);
  const m = new (SSS.has(def.type) ? THREE.MeshSSSNodeMaterial : THREE.MeshPhysicalNodeMaterial)(); m.name = 'lens-look-' + def.type;
  const c = ctx(env, U); BUILD[def.type](c, m);
  let cur = id;
  const h = {
    material: m, U, type: def.type, fields: c.fields, get id() { return cur; },
    set(v = {}) { return setU(U, v); },
    /** another look: same type -> its defaults as uniforms ({ rebuild: false }); another type -> { rebuild: true } (make a new one) */
    setLook(next, v = {}) { const d = lookById[next]; if (!d || d.type !== def.type) return { rebuild: true }; cur = next; setU(U, { ...lookDefaults(next), ...(FIXED[next] ?? {}), ...v }); return { rebuild: false }; },
  };
  h.set(values);
  m.userData.look = h; m.userData.lensClass = 'look';
  return h;
}

/*
 * a membrane look: the organic membrane's Solid level with the preset's whole knob set; another membrane look is uniforms only (membrane.js set takes every knob, so nothing of the
 * one before is kept); h.U is the membrane's own uniforms (its colours are three numbers each there)
 */
function membraneLook(env, def, values) {
  const M = createMembraneMaterials(env, { ...def.full, ...values }, { levels: ['solid'] }), m = M.solid; let cur = def.id;
  const h = { material: m, U: M.made.U, type: 'membrane', fields: [], membrane: M, get id() { return cur; },
    set(v = {}) { return M.set(v); },
    setLook(next, v = {}) { const d = lookById[next]; if (!d || d.type !== 'membrane') return { rebuild: true }; cur = next; return M.set({ ...d.full, ...v }); } };
  m.name = 'lens-look-membrane'; m.userData.look = h; m.userData.lensClass = 'look';
  return h;
}
