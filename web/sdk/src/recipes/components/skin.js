// The skin shader of the component system: one MeshStandardNodeMaterial for living surfaces made with the organic ops (organic.js), named by a graph's material slot as { shader: 'skin',... } the way a wall names { shader: 'masonry' } (kit/masonry.js). It reads what stalk and fronds write on every vertex: uv (u round, v along) and the shade attribute (1 exposed, 0 deep in a fold or inside the crown). What it draws, each a slot field (a number, a hex colour, or the name of a knob of the graph): colours [low, mid, high] a gradient by `along`: 'height' (the slot's own bounds, low at the foot) or 'uv' (root to tip of a frond, foot to crown of a stalk); mid (0..1) where the middle colour sits cavity (0..1) how dark the folds and the crown's inside go mottle (0..1) a slow blotching, so no two hands of skin match stripes, stripeDepth fine grooves across the length (a bulb's striations): count, and weight 0..1 fibres, fibreDepth fine grooves along it (bark, bundled stalks) relief (m), patternTint how deep the grooves read in the light, and how much they darken the colour glow, glowColour a soft light from within on the upper side (subsurface, soft) rim, rimColour a fresnel rim, stronger toward the tip and facing up (golden rims) rough roughness wrap (0..1), transmit v3: the glow follows the KEY LIGHT (setSkinLight: one shared direction, the scene's sun): luminous on the lit side, wrapping softly past the terminator (subsurface), and transmit: light through the thin edges when the sun is behind glowTop (0..1), stripeGlow v4: a light from within at the top that does not wait for the key light, and how much the stripes band that inner light (striations that still read far off, where the relief alone is below a pixel) v5: tintBy 'u' + warmColours [low, mid, high] a second, warm family, mixed in by the mesh's u (the field op's warm share per copy) florets, floretDepth (m), floretOctaves cauliflower lobes in the shader (lobes.js), lobes per metre pores, poreDepth (m) pits, per metre v6: coral: true ONE detail block for every coral member, so they share one shader and differ by uniforms only: florets, floretDepth, floretOctaves (to 5), beadR (the last octave as fine separate beads), floretFrom (the depth v where the granular florets begin; below it the smooth trunk) rdScale (tiles per metre of the baked reaction-diffusion texture: maze, spots, holes), mazeDepth, poreDepth, holeDepth (m) combFreq, combDepth (m): fibres combed down the smooth part (along the surface's uphill), detailCavity (0..1: the crevices of florets, maze and holes go dark), lobeGlow (crowns lit through) The texture comes from loadSkinDetail(THREE) (await it before building materials; without it the reaction-diffusion terms are left out). v8: a coral skin's lobes are soft domes (lobes.js soft; softLobes: false for the old hemispheres), so up close the florets read as beads, not fish scales v9: crevTint (crevices deepen into the member's own hue, not grey), sheetGlow (lace: light straight through a thin sheet, thinner between the ribs), sway (a slot's lines drift in a slow damped current in the vertex shader, root still): all off by default, so every earlier variation draws as it did v10: lace solid: true (a fan's never-cut veins and membrane drawn opaque, no alpha test), veinLight (the veins lit pale over the membrane) Uniforms only differ between slots of one kind; the node graph is the same for every slot with the same switches.
import { cauliflowerLobes, pores as poresOf, rdOf, combed, strata as strataOf } from './lobes.js';
let KEY = null, RD_TEX = null, RD_LOADING = null;
/* the baked reaction-diffusion texture, tiled, mipmapped; resolves to the texture (or null when it cannot be read) */
export function loadSkinDetail(THREE, url) {
  if (RD_TEX) return Promise.resolve(RD_TEX);
  const urls = url ? [url] : [new URL('/tex/coral/rd.png', import.meta.url).href, new URL('/tex/coral/rd.png', import.meta.url).href];
  return (RD_LOADING ??= (async () => {
    for (const u of urls) {
      try { const t = await new THREE.TextureLoader().loadAsync(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return (RD_TEX = t); } catch { /* the next */ }
    }
    return null;
  })());
}
/** the key light every skin's glow follows (a scene sets it to its sun's direction, toward the light); shared by all skin materials, so it is one uniform */
export function skinLight(THREE, TSL) { return (KEY ??= TSL.uniform(new THREE.Vector3(0.35, 0.85, 0.4).normalize())); }
export function setSkinLight(dir) { if (KEY) KEY.value.set(dir.x ?? dir[0], dir.y ?? dir[1], dir.z ?? dir[2]).normalize(); else pendingKey = dir; }
let pendingKey = null;
const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);

export function skinMaterial(env, P = {}, slot = {}, geo = null) {
  const { THREE, TSL } = env, { Fn, float, vec4, uniform, uv, attribute, mix, smoothstep, sin, dot, normalize, cross, sign, abs, clamp, pow, positionLocal, positionWorld, normalWorldGeometry, positionViewDirection, normalView, cameraViewMatrix, cameraPosition, dFdx, dFdy, fwidth, mx_noise_float } = TSL;
  const val = (x, d) => (typeof x === 'string' && P[x] !== undefined ? P[x] : x ?? d), num = (x, d) => { const v = +val(x, d); return Number.isFinite(v) ? v : d; }, col = (x, d) => new THREE.Color(hex(val(x, d)) ?? d);
  const cs = (slot.colours ?? []).map((c, i) => col(c, ['#6a3a22', '#c8744a', '#f2c09a'][i] ?? '#999999'));
  while (cs.length < 3) cs.push(cs[cs.length - 1]?.clone() ?? new THREE.Color('#999999'));
  if (geo && !geo.boundingBox) geo.computeBoundingBox?.();
  const bb = geo?.boundingBox, y0 = bb ? bb.min.y : 0, y1 = bb ? bb.max.y : 1, byHeight = slot.along === 'height', hasStripes = num(slot.stripes, 0) > 0 && num(slot.stripeDepth, 0) > 0, hasFibres = num(slot.fibres, 0) > 0 && num(slot.fibreDepth, 0) > 0;
  const hasLobes = num(slot.florets, 0) > 0 && num(slot.floretDepth, 0) > 0, hasPores = num(slot.pores, 0) > 0 && num(slot.poreDepth, 0) > 0, warmBy = slot.tintBy === 'u';
  const ws = (slot.warmColours ?? []).map((c, i) => col(c, ['#a9584a', '#e08a78', '#f7c9ad'][i] ?? '#e08a78')); while (ws.length < 3) ws.push(ws[ws.length - 1]?.clone() ?? new THREE.Color('#e08a78'));
  const U = {
    c0: uniform(cs[0]), c1: uniform(cs[1]), c2: uniform(cs[2]), mid: uniform(num(slot.mid, 0.5)), y0: uniform(y0), y1: uniform(Math.max(y0 + 1e-3, y1)), cavity: uniform(num(slot.cavity, 0.5)), mottle: uniform(num(slot.mottle, 0.12)),
    mScale: uniform(num(slot.mottleScale, 1.6)), stripes: uniform(num(slot.stripes, 0)), sDepth: uniform(num(slot.stripeDepth, 0)), fibres: uniform(num(slot.fibres, 0)), fDepth: uniform(num(slot.fibreDepth, 0)),
    glow: uniform(num(slot.glow, 0)), glowC: uniform(col(slot.glowColour, '#ffb98a')), rim: uniform(num(slot.rim, 0)), rimC: uniform(col(slot.rimColour, '#ffd28a')), rough: uniform(num(slot.rough, 0.6)),
    tint: uniform(num(slot.patternTint, 0.1)), relief: uniform(num(slot.relief, 0.003)), wrap: uniform(num(slot.wrap, 0.5)), transmit: uniform(num(slot.transmit, 0)),
    glowTop: uniform(num(slot.glowTop, 0)), sGlow: uniform(num(slot.stripeGlow, 0)),
    w0: uniform(ws[0]), w1: uniform(ws[1]), w2: uniform(ws[2]), lobeF: uniform(num(slot.florets, 0)), lobeD: uniform(num(slot.floretDepth, 0)), poreF: uniform(num(slot.pores, 0)), poreD: uniform(num(slot.poreDepth, 0)),
  };
  // the fine detail, built once and shared by the colour and the normal
  const CORAL = slot.coral === true;
  const LOBE = hasLobes || CORAL ? cauliflowerLobes(TSL, positionLocal.mul(U.lobeF), { octaves: num(slot.floretOctaves, CORAL ? 4 : 3), beadR: CORAL ? num(slot.beadR, 0.55) : undefined, beadGain: CORAL ? num(slot.beadGain, 0.45) : undefined, soft: CORAL && slot.softLobes !== false }).toVar() : null, PORE = hasPores && !CORAL ? poresOf(TSL, positionLocal.mul(U.poreF)) : null;
  // v6, the coral block: granular florets above floretFrom, combed fibres below; maze, spots and holes from the baked reaction-diffusion; crevices dark, crowns lit through
  let CD = null;
  if (CORAL) {
    const { normalLocal, max, vec3 } = TSL; Object.assign(U, { from: uniform(num(slot.floretFrom, 0.5)), rdS: uniform(num(slot.rdScale, 6)), mazeD: uniform(num(slot.mazeDepth, 0)), poreD2: uniform(num(slot.poreDepth, 0)), holeD: uniform(num(slot.holeDepth, 0)),
      combF: uniform(num(slot.combFreq, 60)), combD: uniform(num(slot.combDepth, 0)), dCav: uniform(num(slot.detailCavity, 0.5)), lGlow: uniform(num(slot.lobeGlow, 0.5)), crevT: uniform(num(slot.crevTint, 0)) });
    const v = clamp(uv().y, 0, 1), gran = smoothstep(U.from.sub(0.08), U.from.add(0.08), v).toVar(), Nl = normalize(normalLocal), up = vec3(0, 1, 0), d = normalize(up.sub(Nl.mul(Nl.y)).add(vec3(0.0001, 0, 0)));
    const combP = combed(TSL, positionLocal.mul(U.combF), d, { freq: 1, stretch: 16 }).toVar();
    const rd = RD_TEX ? rdOf(TSL, RD_TEX, positionLocal, Nl, U.rdS).toVar() : vec3(0.5, 0, 1);
    const on = (u) => clamp(u.mul(2000), 0, 1), mazeOn = on(U.mazeD), poreOn = on(U.poreD2), holeOn = on(U.holeD);
    let hgt = LOBE.mul(U.lobeD).mul(gran).add(rd.x.mul(U.mazeD)).sub(rd.y.mul(U.poreD2)).sub(float(1).sub(rd.z).mul(U.holeD)).add(combP.sub(0.45).mul(U.combD).mul(float(1).sub(gran)));
    let crev = max(max(gran.mul(float(1).sub(smoothstep(0.08, 0.62, LOBE))), float(1).sub(rd.x).mul(mazeOn).mul(0.85)), max(rd.y.mul(poreOn).mul(0.4), float(1).sub(rd.z).mul(holeOn)));
    // v10: strataDepth (m) layered sheets on the smooth part (lobes.js strata), their grooves dark; compiled in only when a slot asks for it (0 keeps the shader as it was)
    if (num(slot.strataDepth, 0) > 0 || slot.strata === true) {
      const sd = slot.strataDir ?? [0.25, 0, 1], dl = Math.hypot(...sd) || 1; Object.assign(U, { strD: uniform(num(slot.strataDepth, 0)), strF: uniform(num(slot.strataFreq, 40)) });
      const S = strataOf(TSL, positionLocal, vec3(sd[0] / dl, sd[1] / dl, sd[2] / dl), { freq: U.strF, warp: num(slot.strataWarp, 1.6), warpScale: 2.2 }).toVar(), sm = float(1).sub(gran);
      hgt = hgt.add(S.mul(U.strD).mul(sm)); crev = max(crev, float(1).sub(S).mul(sm).mul(clamp(U.strD.mul(400), 0, 0.8)));
    }
    hgt = hgt.toVar(); crev = crev.toVar();
    CD = { hgt, crev, gran, lobe: LOBE, comb: combP };
  }
  // v7: lace: true, a webbed fan of bunched lines (field-part.js fans): u is the WEB (1 on a vein, 0 out in the webbing), v the radial share (base 0.. rim 1). Holes are cut where the webbing is thin, broken up by the baked holes pattern so the edges read as filigree; the base stays whole; veins lighter, the webbing lit through. cut (0..1: how much of the webbing opens), holeScale (tiles per metre)
  let LACE = null;
  if (slot.lace === true) {
    const { vec3, max } = TSL; Object.assign(U, { cut: uniform(num(slot.cut, 0.45)), holeS: uniform(num(slot.holeScale, 22)), sheetG: uniform(num(slot.sheetGlow, 0)), veinL: uniform(num(slot.veinLight, 0)) });
    // the holes: round cells (Worley) whose centres open where the webbing is thin; the veins (web high) and the base (rad low) never open; cut 0 keeps it whole
    const web = clamp(uv().x, 0, 1).toVar(), rad = clamp(uv().y, 0, 1).toVar(), f1 = TSL.mx_worley_noise_float(positionLocal.mul(U.holeS), 0.9, 0), cell = float(1).sub(smoothstep(0.18, 0.62, f1));
    const thin = float(1).sub(smoothstep(0.45, 0.8, web)), gap = float(1).sub(smoothstep(U.cut.mul(0.55), U.cut.mul(0.55).add(0.16), web.add(f1.sub(0.4).mul(0.22)))), cutM = max(cell.mul(thin).mul(0.35), gap).mul(smoothstep(0.12, 0.32, rad)), keep = float(1).sub(cutM).toVar();
    LACE = { web, rad, keep };
  }
  const hasTop = num(slot.glowTop, 0) > 0, hasSGlow = hasStripes && num(slot.stripeGlow, 0) > 0;
  const L = skinLight(THREE, TSL); if (pendingKey) { setSkinLight(pendingKey); pendingKey = null; }
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: num(slot.rough, 0.6), metalness: 0 });
  // v10: solid: true draws a lace slot that is never cut (a fan's veins and membrane) opaque, with no alpha test, so the depth test rejects what lies behind before shading (an alpha-tested sheet loses that and every cupped layer is shaded); the same colours and glow, so the solid part and the cut rim match
  if (LACE && slot.solid !== true) { mat.opacityNode = smoothstep(0.47, 0.53, LACE.keep); mat.alphaTest = 0.5; }
  // v9: sway: true moves a slot's lines in the vertex shader, heavily damped: a slow smooth current (a noise field drifting in time, sampled where each vertex rests, so a whole tendril bends together) growing from nothing at the root (v 0) to swayAmp (m) at the tip (v 1), and a slow lift and settle (bob: the float, up against the weight); swaySpeed (the current's drift per second, slow), swayFreq (its size, per metre). GPU-cheap: one draw, no per-frame work on the CPU.
  if (slot.sway) {
    const { time, mx_noise_vec3, vec3 } = TSL; Object.assign(U, { swayA: uniform(num(slot.swayAmp, 0.03)), swayS: uniform(num(slot.swaySpeed, 0.05)), swayF: uniform(num(slot.swayFreq, 1.4)), bob: uniform(num(slot.bob, 0.008)) });
    const t = clamp(uv().y, 0, 1), w = pow(t, 1.6), dr = time.mul(U.swayS), n = mx_noise_vec3(positionLocal.mul(U.swayF).add(vec3(dr, dr.mul(0.6), dr.mul(0.8))));
    mat.positionNode = positionLocal.add(n.mul(vec3(1, 0.4, 1)).mul(U.swayA).mul(w)).add(vec3(0, sin(time.mul(0.21).add(positionLocal.x.mul(2.1)).add(positionLocal.z.mul(1.7))).mul(U.bob).mul(t.mul(t)), 0));
  }
  const tOf = () => (byHeight ? clamp(positionLocal.y.sub(U.y0).div(U.y1.sub(U.y0)), 0, 1) : clamp(uv().y, 0, 1));
  const shadeA = () => attribute('shade', 'float');
  // the relief: fine grooves across (stripes) and along (fibres), wobbled by a slow noise so no groove runs true; each fades out where it would be finer than about two pixels (no moire far off)
  const height = () => {
    let h = float(0); const w = mx_noise_float(positionLocal.mul(U.mScale.mul(2.3))).toVar();
    if (hasStripes) { const a = uv().y.mul(U.stripes); h = h.add(sin(a.mul(6.2832).add(w.mul(1.4))).mul(U.sDepth).mul(clamp(float(1).sub(fwidth(a).mul(2.5)), 0, 1))); }
    if (hasFibres) { const a = uv().x.mul(U.fibres); h = h.add(float(0.5).sub(abs(sin(a.mul(3.1416).add(w.mul(2.2))))).mul(U.fDepth).mul(clamp(float(1).sub(fwidth(a).mul(1.5)), 0, 1))); }
    return h;
  };
  const baseOf = (t) => { const cool = mix(mix(U.c0, U.c1, smoothstep(0, U.mid, t)), U.c2, smoothstep(U.mid, 1, t)); return warmBy ? mix(cool, mix(mix(U.w0, U.w1, smoothstep(0, U.mid, t)), U.w2, smoothstep(U.mid, 1, t)), clamp(uv().x, 0, 1)) : cool; };
  mat.colorNode = Fn(() => {
    const t = tOf().toVar(), base = baseOf(t).toVar();
    const m = mx_noise_float(positionLocal.mul(U.mScale)).mul(0.5).add(mx_noise_float(positionLocal.mul(U.mScale.mul(4.1))).mul(0.25)), sh = shadeA();
    const cav = mix(float(1).sub(U.cavity), float(1), smoothstep(0.05, 0.85, sh));
    let c = base.mul(m.mul(U.mottle).add(1)).mul(cav);
    if (hasStripes || hasFibres) c = c.mul(height().mul(U.tint).add(1));
    if (CD) c = c.mul(float(1).sub(CD.crev.mul(U.dCav))).mul(mix(float(0.94), float(1.07), CD.lobe.mul(CD.gran))).mul(CD.comb.sub(0.45).mul(U.tint).mul(float(1).sub(CD.gran)).add(1));
    // v9: crevTint deepens the crevices into the member's own hue (light through coral gathers saturated in its cavities), not toward grey; 0 as before
    if (CD) c = c.mul(mix(TSL.vec3(1, 1, 1), base.mul(1.7), CD.crev.mul(U.crevT)));
    else if (LOBE) c = c.mul(mix(float(1).sub(U.tint.mul(0.7)), float(1.04), LOBE));
    if (PORE) c = c.mul(float(1).sub(PORE.mul(U.tint).mul(1.5)).max(0.2));
    // lace: the veins paler and creamy, the webbing the deeper colour between them
    if (LACE) c = mix(c.mul(0.92), mix(c, U.c2, 0.55).mul(1.06), smoothstep(0.35, 0.95, LACE.web));
    return c;
  })();
  if (hasStripes || hasFibres || LOBE || PORE) mat.normalNode = Fn(() => {
    let hgt = hasStripes || hasFibres ? height().mul(U.relief) : float(0); if (CD) hgt = hgt.add(CD.hgt); else if (LOBE) hgt = hgt.add(LOBE.mul(U.lobeD)); if (PORE) hgt = hgt.sub(PORE.mul(U.poreD));
    const Pw = positionWorld, Ng = normalize(normalWorldGeometry), dPx = dFdx(Pw), dPy = dFdy(Pw), q1 = cross(dPy, Ng), q2 = cross(Ng, dPx), det = dot(dPx, q1), grad = sign(det).mul(dFdx(hgt).mul(q1).add(dFdy(hgt).mul(q2)));
    return normalize(cameraViewMatrix.mul(vec4(normalize(abs(det).mul(Ng).sub(grad)), 0)).xyz);
  })();
  mat.emissiveNode = Fn(() => {
    const t = tOf(), fres = float(1).sub(clamp(dot(normalize(normalView), positionViewDirection), 0, 1)).toVar(), N = normalize(normalWorldGeometry).toVar(), up = clamp(N.y.add(0.35), 0, 1), sh = shadeA();
    // the light from within: strongest where the key light falls, wrapping softly round past the terminator (subsurface), a little everywhere; through the thin edges when the light is behind
    const wrapK = clamp(dot(N, L).add(U.wrap).div(U.wrap.add(1)), 0, 1), V = normalize(cameraPosition.sub(positionWorld)), back = pow(clamp(dot(V, L).negate(), 0, 1), 2).mul(pow(fres, 1.5));
    // v7: a coral skin glows in its own colour (light through the material takes the material's hue), so a violet trunk stays violet in the backlight
    const gc = (CORAL ? mix(U.glowC, baseOf(t).mul(1.5), 0.7) : U.glowC).toVar();
    const glow = gc.mul(U.glow).mul(mix(float(0.25), float(1), smoothstep(U.mid.mul(0.4), 1, t))).mul(pow(wrapK, 1.3).mul(0.85).add(0.15)).mul(fres.mul(0.35).add(0.65)).add(gc.mul(U.transmit).mul(back).mul(smoothstep(0.1, 0.7, sh)));
    const rim = U.rimC.mul(U.rim).mul(pow(fres, 2.2)).mul(t.mul(0.7).add(0.3)).mul(up.mul(0.7).add(0.3)).mul(smoothstep(0.1, 0.7, sh));
    let inner = glow;
    // coral: light through the material gathers in the crowns of the florets and leaves the crevices (a subsurface feel at the scale of the beads)
    if (CD) inner = inner.mul(float(1).sub(CD.crev.mul(0.7))).mul(CD.lobe.mul(CD.gran).mul(U.lGlow).add(float(1).sub(U.lGlow.mul(0.35))));
    // lace: the thin webbing glows through more than the veins
    if (LACE) inner = inner.mul(float(1.55).sub(LACE.web.mul(0.75)));
    // v9: light straight through a thin sheet when the sun is behind it (no fresnel: a sheet facing you glows most), thinner between the ribs than on them (a thickness-based subsurface feel); sheetGlow 0 as before
    if (LACE) inner = inner.add(gc.mul(U.sheetG).mul(clamp(dot(N, L).negate(), 0, 1).mul(0.7).add(pow(clamp(dot(V, L).negate(), 0, 1), 3).mul(0.6))).mul(float(1.3).sub(LACE.web.mul(0.8))).mul(smoothstep(0.1, 0.7, sh)));
    // v10: veinLight lifts the veins with a pale light of their own, wrapping round like the glow; 0 as before
    if (LACE) inner = inner.add(U.c2.mul(LACE.web.mul(LACE.web)).mul(U.veinL).mul(pow(wrapK, 1.2).mul(0.6).add(0.4)).mul(smoothstep(0.1, 0.7, sh)));
    if (hasTop) inner = inner.add(U.glowC.mul(U.glowTop).mul(smoothstep(0.45, 0.97, t)).mul(fres.mul(0.3).add(0.7)));
    if (hasSGlow) { const a = uv().y.mul(U.stripes), w = mx_noise_float(positionLocal.mul(U.mScale.mul(2.3))); inner = inner.mul(float(1).add(sin(a.mul(6.2832).add(w.mul(1.4))).mul(U.sGlow).mul(clamp(float(1.3).sub(fwidth(a).mul(1.6)), 0, 1)))); }
    return inner.add(rim);
  })();
  mat.roughnessNode = U.rough.mul(mx_noise_float(positionLocal.mul(U.mScale.mul(3))).mul(0.15).add(1));
  mat.userData.skin = { slot, uniforms: U }; mat.name = 'skin-' + (slot.name ?? 'part');
  return mat;
}
export const SKIN_SHADERS = { skin: (env, P, slot, geo) => skinMaterial(env, P, slot, geo) };
