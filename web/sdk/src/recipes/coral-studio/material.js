// coral-studio/material.js: THE CORAL STUDIO SKIN: pores and polyp cells, bark, ridges that catch the light, a pearl film and a rim of colour. The noise is shading/value-noise.js; the bark is baked into the shape (geometry.js), so shadows agree with it. own light model, which is where its teal enamel bark, matte base, coloured grazing highlights, pearl film and the glowing polyp beads come from). This is template.html's GLSL, lines 41 to 375, as TSL, term for term. The shared noise it needs lives in the stack: shading/value-noise.js. the bark is baked into the geometry at K.barkAmount (geometry.js bakeBark: shadows, picking and meshlets agree); setSun(dir) turns the rig about the vertical so the key comes from the scene's sun every fwidth is taken before any branch (WGSL derivative uniformity); the film's network takes its footprint from outside its branch Lit: Live uniforms, no rebuild: pore, barkAmount, iridescence, curvatureLight, fresnel, through (the skin block's light through), look (0 studio, 1 art, 2 clay, 3 soft). coralStudioMaterial(THREE, TSL, K, { still, sun }) -> MeshStandardNodeMaterial (the skin block's lighting) userData.breakup.set(knobs) (the playground's live hook), userData.coralStudio.setSun([x, y, z])
import { valueNoiseKit } from '../../shading/value-noise.js';
import { livingSkin, livingUniforms, applyLiving } from '../../shading/living-skin.js'; import { newLook } from '../../shading/look-rounds.js';
import { translucentNodes } from '../../materials/blocks/translucent.js';
import { skinNodes, sunOf } from '../../materials/blocks/skin.js';
import { shadowLean } from '../../shading/detail-layers.js';

/* every live material's rig { U, KEY, name } (removed on dispose), for the page check of the rig following the scene's sun */
export const RIGS = new Set();
export const LIVE_KEYS = ['pore', 'barkAmount', 'iridescence', 'curvatureLight', 'fresnel', 'through'];
/*
 * the GLSL's own light is ambient (0.41, 0.32, 0.40) + key (1.44, 1.21, 0.97) x max(0, 0.68 N.L + 0.32), which is an ambient of
 * ambient + 0.32 key and a directional key of 0.68 key, exactly, wherever N.L >= 0.
 * (three's Lambert is albedo / pi); in a scene the sun and sky take their place.
 */
export const STUDIO_LIGHT = { ambient: [0.41 + 0.32 * 1.44, 0.32 + 0.32 * 1.21, 0.4 + 0.32 * 0.97], key: [0.68 * 1.44, 0.68 * 1.21, 0.68 * 0.97], dir: [-0.68, 0.7, 0.34] };
export const LOOKS = ['studio', 'art', 'clay', 'soft'];
const KEY = [-0.68, 0.7, 0.34];

export function coralStudioMaterial(THREE, TSL, K, o = {}) {
  const T = TSL, { Fn, If, float, vec2, vec3, attribute, uniform, smoothstep, step, mix, clamp: cl, abs, max, min, pow, exp, cos, sin, atan, sqrt, normalize, dot, cross, length, sign, fwidth, dFdx, dFdy,
    fract, floor, positionGeometry, positionLocal, positionWorld, cameraPosition, normalLocal, modelNormalMatrix, select } = T;
  const reef = K.id === 8 ? 1 : K.id === 9 ? 2 : 0, rose = reef === 2 ? 1 : 0, H0 = Math.max(0.01, +(K.height ?? 3)), baked0 = +(K.barkAmount ?? 0);
  const N = valueNoiseKit(TSL), noise = N.noise, hash = N.hash, network = N.network;
  const U = { pore: uniform(+(K.pore ?? 1)), bark: uniform(baked0), baked: uniform(baked0), height: uniform(H0), iri: uniform(+(K.iridescence ?? 0)), curv: uniform(+(K.curvatureLight ?? 0)), fres: uniform(+(K.fresnel ?? 0)),
    look: uniform(Math.max(0, LOOKS.indexOf(K.look ?? 'studio'))), rig: uniform(new THREE.Matrix3()) };
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 }); m.name = 'coral-studio' + (reef ? '-' + ['', 'vault', 'rose'][reef] : '');
  const part = attribute('partId', 'float'), diam = attribute('thick', 'float'), zone = attribute('seed', 'float'), ao = attribute('occlusion', 'float'), curveu = attribute('curveu', 'float'), uvA = attribute('uv', 'vec2'), C = attribute('color', 'vec3');
  /* the shared bark bend (template 45-51), and its slope for the normal (55-56) */
  const H = U.height, baked = U.baked;
  const bend = (y, a) => { const hh = y.div(H), mask = smoothstep(0.01, 0.14, hh).mul(float(1).sub(smoothstep(0.42, 0.79, hh))), s0 = sin(y.mul(8.7).add(0.21)), s1 = sin(y.mul(6.6).add(1.97));
    const f0 = sin(y.mul(21.3).add(s0.mul(1.35))), f1 = sin(y.mul(25.9).add(s1.mul(1.35)));
    return vec2(s0.mul(0.018).add(f0.mul(0.007)), s1.mul(0.018).add(f1.mul(0.007))).mul(mask.mul(min(a, 1.6).add(max(0, a.sub(1.6)).mul(0.4))).mul(min(1, H.mul(0.4)))); };
  const inBark = (y) => step(y, H.mul(0.79));
  const slopeOf = (y, a) => bend(y.add(0.001), a).sub(bend(y.sub(0.001), a)).mul(500);
  /* the stage copy: positions move by the live amount less the baked one; the still copy never moves (meshlet-safe) */
  if (!o.still) { const y = positionLocal.y, d = bend(y, U.bark).sub(bend(y, baked)).mul(inBark(y)); m.positionNode = positionLocal.add(vec3(d.x, 0, d.y)); }

  const studio = Fn(() => {
    /* varyings (template 42, 52): P the undisplaced position (the baked bark taken back out), N the normal with the bark's slope (the live difference on the stage copy) */
    const G = positionGeometry, yb = G.y, off = bend(yb, baked).mul(inBark(yb)), P = vec3(G.x.sub(off.x), yb, G.z.sub(off.y)).toVar();
    let Nl = normalLocal;
    if (!o.still) { const ds = slopeOf(yb, U.bark).sub(slopeOf(yb, baked)).mul(inBark(yb)); Nl = vec3(Nl.x, Nl.y.sub(dot(Nl.xz, ds)), Nl.z); }
    const flow = vec3(uvA, curveu).toVar(), Pw = positionWorld;
    const rigd = (d) => normalize(U.rig.mul(vec3(...d)));
    /* 62 to 92: the frame, footprint, curvature (every derivative before any branch) */
    const n = normalize(modelNormalMatrix.mul(Nl)).toVar(), v = normalize(cameraPosition.sub(Pw)).toVar(), l = rigd(KEY).toVar();
    const w = length(fwidth(P)).toVar(), smoothN = n.mul(1).toVar();
    const px = dFdx(Pw), py = dFdy(Pw);
    const curvature = cl(dot(dFdx(n), px).add(dot(dFdy(n), py)).mul(0.018).div(max(1e-8, dot(px, px).add(dot(py, py)))), -1, 1).toVar();
    const facingN = cl(dot(n, v), 0, 1).toVar();
    const living = smoothstep(2.4, 3, part).toVar(), flute = float(1).sub(smoothstep(0.2, 0.8, part)).toVar();
    const q = P.add(vec3(noise(P.mul(11)).mul(0.025), noise(P.mul(8).add(4)).mul(0.019), noise(P.mul(6)).mul(0.024))).toVar();
    const grain = noise(q.mul(48)).toVar(), micro = noise(P.mul(135).add(grain)).toVar(), macro = noise(P.mul(7)).toVar(), cell = noise(q.mul(34)).toVar();
    const small = float(1).sub(smoothstep(0.0008, 0.005, w)).toVar(), pits = float(1).sub(smoothstep(0.22, 0.42, micro)).mul(small).toVar();
    const f = vec3(flow.xy.mul(9), flow.z.mul(4)).toVar(); f.addAssign(noise(f.mul(0.75)).mul(0.48).add(grain.mul(0.16))); const wf = length(fwidth(f)).toVar();
    const vein = noise(f.mul(1.6)).toVar(), thread = pow(max(0, float(1).sub(abs(noise(f.mul(2.7)).sub(0.49)).mul(3))), 3).mul(smoothstep(0.018, 0.15, diam)).toVar();
    const ridges = mix(cell, vein, flute.mul(smoothstep(0.03, 0.16, diam))).toVar();
    const freckles = float(1).sub(smoothstep(0.17, 0.3, grain)).mul(float(1).sub(smoothstep(0.004, 0.012, w))).toVar();
    const dust = noise(P.mul(380).add(grain.mul(2))).toVar();
    /*
 * the bump is dFdx(h), one value per 2 x 2 pixel quad, so a height term finer than about four pixels flips the normal quad by quad.
 * Each term the height used unfaded now fades to its mean by its own period against the footprint (w in object metres, wf in the flow's units): seen, unchanged; under a few pixels, flat
 */
    const res = (period, ww = w) => float(1).sub(smoothstep(period * 0.12, period * 0.35, ww)), toMean = (x, k) => x.sub(0.5).mul(k).add(0.5);
    const gH = toMean(grain, res(0.021)).toVar(), rH = mix(toMean(cell, res(0.029)), toMean(vein, res(0.625, wf)), flute.mul(smoothstep(0.03, 0.16, diam))).toVar(), threadH = thread.mul(res(0.2, wf)).toVar(), fF = res(0.071).toVar(), mF = res(0.059).toVar();
    const film = step(6.5, part).toVar(), tissue = float(1).sub(film).mul(step(4.5, part)).add(step(2.5, part).sub(step(3.5, part))).toVar();
    /* the film's vessel network coordinates and their footprints, outside the branch (134-139) */
    const t0 = flow.z, st = vec2(flow.x.mul(34).sub(t0.mul(1.8)).add(flow.y.mul(28)), t0.mul(3.1).add(flow.y.mul(4))).toVar();
    st.addAssign(vec2(sin(st.y.mul(2).add(flow.y)).mul(0.21).add(sin(st.x.mul(1.6)).mul(0.12)), sin(st.x.mul(0.87)).mul(0.24)).add(grain.mul(0.13)));
    const st2 = st.mul(2.78).add(cell.mul(0.18)).toVar(), aa1 = min(0.18, length(fwidth(st)).mul(0.38)).toVar(), aa2 = min(0.18, length(fwidth(st2)).mul(0.38)).toVar();
    /* 103 to 128: polyp cells on the tissue (one 27-cell search, the nearest direction for the septa) */
    const lip = float(0).toVar(), mouth = float(0).toVar(), fold = float(0).toVar(), septa = float(0).toVar(), walls = float(0).toVar();
    If(tissue.greaterThan(0.5), () => {
      const grid = q.mul(25).add(noise(P.mul(12)).mul(0.41)), ip = floor(grid).toVar(), fp = fract(grid).toVar();
      const best = float(3).toVar(), second = float(3).toVar(), nearest = vec3(0).toVar();
      T.Loop({ start: -1, end: 1, condition: '<=', name: 'i' }, { start: -1, end: 1, condition: '<=', name: 'j' }, { start: -1, end: 1, condition: '<=', name: 'k' }, ({ i, j, k }) => {
        const oo = vec3(float(i), float(j), float(k)), rnd = hash(ip.add(oo)), delta = oo.add(0.16).add(fract(rnd.mul(vec3(1, 13.14, 37.25))).mul(0.68)).sub(fp).toVar(), dist2 = dot(delta, delta).toVar();
        If(dist2.lessThan(best), () => { nearest.assign(delta); });
        second.assign(min(second, max(dist2, best))); best.assign(min(best, dist2));
      });
      const d = sqrt(best).toVar(), fade = float(1).sub(smoothstep(0.004, 0.019, w));
      lip.assign(exp(d.sub(0.32).mul(d.sub(0.32)).mul(-74)).mul(fade).mul(grain.mul(0.63).add(0.37)));
      mouth.assign(float(1).sub(smoothstep(0.07, 0.26, d)).mul(fade));
      fold.assign(noise(q.mul(14).add(cell.mul(0.6))));
      if (reef) {
        const tangent = normalize(cross(n, select(abs(n.y).lessThan(0.94), vec3(0, 1, 0), vec3(1, 0, 0)))), turn = atan(dot(nearest, cross(n, tangent)), dot(nearest, tangent).add(0.0001));
        septa.assign(pow(cos(turn.mul(11).add(grain.mul(2))).mul(0.5).add(0.5), 3).mul(lip).mul(float(1).sub(smoothstep(0.002, 0.009, w))));
        walls.assign(float(1).sub(smoothstep(0.015, 0.095, sqrt(second).sub(d))).mul(fade));
      }
    });
    /* 129 to 140: the lengthwise membranes' vessels and lace */
    const vessels = float(0).toVar(), lace = float(0).toVar();
    If(film.greaterThan(0.5), () => { vessels.assign(network(st, mix(0.086, 0.024, t0), aa1)); lace.assign(network(st2, float(0.031), aa2)); });
    /* 141 to 155: the Rose shelf (plate, border, gills, underside) */
    const plate = (rose ? step(4.5, part).mul(step(part, 5.5)) : float(0)).toVar(), border = plate.mul(exp(zone.add(0.025).mul(zone.add(0.025)).mul(-66))).toVar();
    const gills = float(0).toVar();
    If(part.greaterThan(4.5).and(part.lessThan(5.5)).and(flow.z.lessThan(0)), () => {
      const phi = atan(flow.y, flow.x), pattern = phi.mul(112).sub(flow.z.mul(5)).add(sin(phi.mul(13).add(flow.z.mul(3)))).add(grain.mul(0.39));
      const fade = float(1).sub(smoothstep(0.009, 0.041, w.div(max(0.15, flow.z.negate()))));
      gills.assign(mix(float(0.22), pow(cos(pattern).mul(0.5).add(0.5), 3), fade).mul(smoothstep(0.11, 0.55, flow.z.negate())));
    });
    const underside = plate.mul(float(1).sub(smoothstep(-0.16, 0.045, zone))).toVar();
    If(underside.greaterThan(0).or(border.greaterThan(0.15)), () => { lip.mulAssign(0.015); mouth.mulAssign(0.02); fold.assign(fold.sub(0.5).mul(0.16).add(0.5)); });
    /*
 * ours: a polyp rosette under about two pixels across melts into the plain body colour (its calyx terms fade), so the smaller rosettes mid leaves out are
 * already gone when the level switches; a filament (thin) is judged by its rosette's size (3 cm), never by its own thickness, so the beads stay at near
 */
    const rosFade = smoothstep(1.5, 5, max(diam, 0.03).div(max(w, 1e-6)));
    /* 156 to 171: the reef's fibre, marble, rods, sugar, clouds, cross ribs, ring */
    const fibre = float(0).toVar(), marble = float(0).toVar(), rods = float(0).toVar(), sugar = float(0).toVar(), clouds = float(0).toVar(), crossRibs = float(0).toVar(), ring = float(0).toVar();
    const wood = float(1).sub(smoothstep(0.8, 2, part)).toVar(), calyx = float(1).sub(smoothstep(0.02, 0.19, abs(part.sub(4)))).mul(rosFade).toVar(), flesh = tissue.mul(float(1).sub(underside)).mul(float(1).sub(border)).toVar();
    if (reef) {
      const phi = atan(flow.y, flow.x.add(0.00001)).toVar(), warp = phi.mul(29).add(noise(q.mul(5)).mul(2.4)).add(grain.mul(0.72));
      fibre.assign(pow(cos(warp).mul(0.5).add(0.5), 5).mul(wood).mul(float(1).sub(smoothstep(0.047, 0.16, w.div(max(0.001, diam))))));
      marble.assign(noise(q.mul(17).add(vec3(grain, cell, macro).mul(0.63))));
      rods.assign(pow(cos(phi.mul(12).add(grain.mul(0.46))).mul(0.5).add(0.5), 2).mul(calyx).mul(smoothstep(0.006, 0.026, diam)).mul(float(1).sub(smoothstep(0.003, 0.012, w))));
      sugar.assign(smoothstep(0.65, 0.87, dust).mul(small));
      clouds.assign(noise(q.mul(3.1).add(marble.mul(0.84))));
      crossRibs.assign(pow(sin(phi.mul(183).add(zone.mul(6)).add(cell.mul(1.23))).mul(0.5).add(0.5), 3).mul(border).mul(float(1).sub(smoothstep(0.004, 0.016, w))));
      ring.assign(exp(zone.sub(0.163).mul(zone.sub(0.163)).mul(-430)).mul(plate));
    }
    /* 172 to 184: the height */
    const h = gills.mul(0.0013).add(U.pore.mul(film).mul(vessels.mul(0.00125).add(lace.mul(0.00045)))).add(U.pore.mul(tissue).mul(lip.mul(0.0028).sub(mouth.mul(0.004)).add(toMean(fold, fF).mul(0.014))))
      .add(U.pore.mul(rH.mul(0.0036).add(gH.mul(0.00095)).sub(pits.mul(0.0006)).add(micro.mul(small).mul(0.00036)).add(dust.mul(small).mul(0.00016)).add(threadH.mul(flute).mul(0.00066)).sub(freckles.mul(0.001)))).toVar();
    if (reef) {
      h.addAssign(U.pore.mul(tissue).mul(lip.mul(0.0028).sub(mouth.mul(0.002)).add(gH.sub(0.5).mul(0.003))));
      h.addAssign(U.pore.mul(flute).mul(0.0014).mul(threadH));
      h.addAssign(U.pore.mul(fibre.mul(0.00165).add(rods.mul(0.00086)).add(crossRibs.mul(0.0011)).add(sugar.mul(0.00028)).add(flesh.mul(septa.mul(0.00135).sub(walls.mul(0.0018)).add(marble.sub(0.5).mul(mF).mul(0.00145)))).add(ring.mul(0.00088))));
      const thin = float(1).sub(smoothstep(0.004, 0.035, diam)), bark = fibre.mul(0.00098).add(threadH.mul(0.0011)).add(marble.sub(0.5).mul(mF).mul(0.0015)).add(micro.sub(0.5).mul(0.00031).mul(small));
      h.assign(mix(h, U.pore.mul(bark), wood.mul(0.81)));
      h.mulAssign(float(1).sub(thin.mul(0.83).mul(max(wood, calyx))));
      h.mulAssign(float(1).sub(underside.mul(0.52)));
      h.addAssign(underside.mul(gills).mul(0.00067));
    }
    /* 185 to 203: weathered bark (continuous object-space grain across stem seams) */
    const weather = U.bark.mul(wood).toVar(), cleft = float(0).toVar(), scaleLip = float(0).toVar(), scab = float(0).toVar(), worn = float(0).toVar();
    If(weather.greaterThan(0), () => {
      const drift = vec3(macro.sub(0.5), cell.sub(0.5), noise(P.mul(5.7).add(11)).sub(0.5)), knot = P.add(drift.mul(0.128)).add(vec3(grain, micro, vein).mul(0.014)).toVar();
      const mass = noise(knot.mul(vec3(11, 6, 11))).toVar(), rift = noise(knot.mul(vec3(24, 10, 24)).add(mass.mul(1.4))), band = noise(P.add(drift.mul(0.054)).mul(vec3(15, 43, 15)).add(mass.mul(2))).toVar();
      const split = abs(rift.sub(0.48)).toVar(), fade = float(1).sub(smoothstep(0.005, 0.021, w)).toVar();
      worn.assign(smoothstep(0.22, 0.74, mass.add(band.sub(0.5).mul(0.18))));
      cleft.assign(float(1).sub(smoothstep(0.012, 0.085, split)).mul(smoothstep(0.22, 0.56, band)).mul(fade));
      scaleLip.assign(exp(split.sub(0.092).mul(split.sub(0.092)).mul(-490)).mul(worn).mul(fade));
      scab.assign(band.sub(0.5).mul(res(0.023)).mul(worn.add(0.31)).add(mass.sub(0.5).mul(res(0.09)).mul(0.74)).add(gH.sub(0.5).mul(0.22)));   /* the band 43 a metre up the trunk, its slope about 7 at bark 3, was the mosaic's worst term */
      h.assign(mix(h, h.mul(0.28), cl(weather, 0, 1)));
      const extra = max(0, weather.sub(2));
      h.addAssign(extra.mul(noise(knot.mul(vec3(39, 18, 39))).sub(0.5).mul(0.0028).mul(fade).sub(cleft.mul(0.0009))));
      h.addAssign(weather.mul(scab.mul(0.017).add(scaleLip.mul(0.0034)).sub(cleft.mul(0.0058)).add(micro.sub(0.5).mul(0.00056).mul(small))));
    });
    /* 204 to 205: the derivative bump (world frame; h in metres) */
    const a = dFdx(Pw), b = dFdy(Pw), xx = cross(b, n), yy = cross(n, a), det = dot(a, xx);
    n.assign(normalize(n.sub(sign(det).mul(xx.mul(dFdx(h)).add(yy.mul(dFdy(h)))).div(max(abs(det), 1e-10)))));
    /* 206 to 223: the studio light, pigment, rim, milk, living glow, specular */
    const rim = pow(float(1).sub(cl(dot(n, v), 0, 1)), 3).toVar(), sun = max(0, dot(n, l).mul(0.68).add(0.32)).toVar();
    const light = vec3(0.41, 0.32, 0.4).add(vec3(1.44, 1.21, 0.97).mul(sun));
    const pigment = C.mul(mix(vec3(0.92, 0.82, 0.87), vec3(1.32, 1.12, 0.96), macro)).toVar();
    pigment.mulAssign(grain.mul(0.17).add(0.8).add(ridges.mul(0.22)).add(micro.mul(0.075)).add(dust.sub(0.5).mul(small).mul(0.13)).sub(pits.mul(0.23)).sub(freckles.mul(0.15)).add(thread.mul(flute).mul(0.31)));
    pigment.mulAssign(float(1).add(tissue.mul(fold.sub(0.5).mul(0.35).add(lip.mul(0.15)).sub(mouth.mul(0.45)))));
    const c = pigment.mul(light).add(C.mul(gills).mul(0.52)).toVar();
    c.addAssign(vec3(0.94, 0.28, 0.11).mul(tissue).mul(lip.mul(0.1).add(0.076)).mul(smoothstep(-0.4, 0.86, dot(n, l.negate()))).mul(float(1).sub(mouth)));
    c.addAssign(vec3(0.12, 0.06, 0.027).mul(lip).mul(sun.add(0.22)));
    const upper = smoothstep(-0.7, 0.6, n.y).toVar(), milk = vec3(1, 0.68, 0.41);
    c.addAssign(milk.mul(rim).mul(upper.mul(0.34).add(0.14).add(living.mul(0.24))).mul(sun.add(0.36)));
    c.addAssign(vec3(0.35, 0.17, 0.08).mul(pow(cl(float(1).sub(dot(n, v)), 0, 1), 4)).mul(upper.mul(0.65).add(0.35)));
    c.addAssign(vec3(1, 0.21, 0.08).mul(0.07).add(milk.mul(upper).mul(grain).mul(0.15)).mul(living).mul(float(1).sub(mouth)));
    c.addAssign(milk.mul(micro.mul(0.092).add(0.055)).mul(pow(max(0, dot(n, normalize(l.add(v)))), 24)));
    /* 224 to 237: the lengthwise membrane (film) */
    If(film.greaterThan(0.5), () => {
      const t = flow.z, backLight = pow(max(0, dot(n.negate(), l)), 1.3).mul(0.74).add(0.26), glint = pow(float(1).sub(abs(dot(n, v))), 2), bd = smoothstep(0.949, 0.999, t);
      const tint = mix(C, vec3(0.69, 0.45, 0.45).mul(length(C)), macro.mul(0.17).add(0.25)), pearl = cos(vec3(0.8, 2.1, 4.4).add(glint.mul(7)).add(macro.mul(3))).mul(0.5).add(0.5);
      c.assign(mix(c, tint.mul(abs(dot(n, l)).mul(0.49).add(0.62).add(backLight.mul(0.52))), 0.72));
      c.addAssign(vec3(0.91, 0.34, 0.15).mul(backLight.mul(0.21).add(0.09)).mul(t));
      c.addAssign(vec3(0.86, 0.95, 1).mul(pearl).mul(glint.mul(0.155).add(0.026)).mul(grain.mul(0.44).add(0.56)));
      c.addAssign(vec3(0.91, 0.32, 0.11).mul(vessels.mul(0.46).add(lace.mul(0.14))).mul(t.mul(0.32).add(0.68)));
      c.addAssign(vec3(1, 0.55, 0.18).mul(bd.mul(0.44).add(rim.mul(0.08)).add(glint.mul(0.26).mul(smoothstep(0.6, 1, t)))));
      c.addAssign(vec3(0.83, 0.71, 0.64).mul(smoothstep(0.79, 0.96, dust)).mul(small).mul(0.32));
    });
    /* 238 to 341: the reef's own optics: wood, soft polyps, growing margins, enamel, transmission, beads */
    if (reef) If(part.lessThan(5.5), () => {
      const key = rigd([-0.57, 0.82, 0.39]), back = rigd([0.34, 0.74, -0.64]);
      const openLight = smoothstep(0.04, 0.96, ao).toVar(), thin = calyx.mul(float(1).sub(smoothstep(0.004, 0.01, diam))).toVar(), stalk = float(1).sub(smoothstep(2.1, 2.95, part)).toVar();
      const soft = cl(underside.add(border).add(thin), 0, 1).toVar(), tint = vec3(...(rose ? [1, 0.3, 0.48] : [1, 0.43, 0.17]));
      const skinN = normalize(mix(n, smoothN, soft.mul(0.38).add(0.22))).toVar(), wrap = cl(dot(skinN, key).mul(0.63).add(0.37), 0, 1).toVar(), skylight = skinN.y.mul(0.5).add(0.5).toVar();
      const scatter = pow(max(0, dot(skinN.negate(), back)), 1.6).toVar(), fres = pow(float(1).sub(facingN), 2.7).toVar();
      const crest = max(0, curvature).toVar(), valley = max(0, curvature.negate()).toVar();
      const wet = cl(marble.mul(0.62).add(0.28).add(micro.mul(0.16)).sub(wood.mul(0.14)), 0, 1).toVar(), shine = max(0, dot(skinN, normalize(key.add(v)))).toVar();
      const gloss = pow(shine, mix(18, 83, wet)).mul(wet.mul(0.15).add(0.035)).toVar();
      const pearl = cos(vec3(0.25, 2.35, 4.45).add(fres.mul(5.7)).add(clouds.mul(2.7))).mul(0.5).add(0.5);
      const body = C.mul(clouds.mul(0.25).add(0.81).add(marble.mul(0.15))).toVar();
      body.mulAssign(grain.sub(0.5).mul(0.21).add(1).add(micro.sub(0.5).mul(0.13).mul(small)).sub(pits.mul(0.22)).sub(freckles.mul(0.18)));
      body.mulAssign(float(1).add(flesh.mul(fold.sub(0.5).mul(0.36).sub(walls.mul(0.32)).sub(mouth.mul(0.53)).add(lip.mul(0.45)).add(septa.mul(0.28)))));
      body.mulAssign(float(1).add(calyx.mul(rods.mul(0.37).sub(smoothstep(0.75, 1, flow.z).mul(float(1).sub(thin)).mul(0.37)))));
      body.mulAssign(float(1).add(stalk.mul(fibre.mul(0.23).add(thread.mul(0.26)).add(vein.sub(0.5).mul(0.18)))));
      body.mulAssign(mix(vec3(1), vec3(...(rose ? [0.75, 0.51, 0.73] : [0.72, 0.93, 0.91])), stalk.mul(0.69)));
      const sky = mix(vec3(0.18, 0.12, 0.17), vec3(0.42, 0.47, 0.56), skylight), direct = vec3(1.28, 1.1, 0.98).mul(wrap);
      c.assign(body.mul(sky.add(direct)).mul(openLight.mul(0.46).add(0.68)));
      c.addAssign(body.mul(vec3(0.46, 0.2, 0.11)).mul(float(1).sub(skylight)).mul(openLight.mul(0.54).add(0.24)));
      c.addAssign(tint.mul(openLight).mul(lip.mul(0.24).add(septa.mul(0.38))).mul(flesh));
      c.addAssign(vec3(0.99, 0.78, 0.62).mul(sugar.mul(0.14).add(gloss.mul(0.072))).mul(openLight));
      c.addAssign(vec3(1, 0.8, 0.59).mul(stalk).mul(fibre.mul(0.082).add(thread.mul(0.057))).mul(openLight));
      /* backlit membranes, pale axial filaments and their darker roots */
      c.addAssign(tint.mul(scatter).mul(openLight.mul(0.18).add(0.09)).mul(flesh.mul(0.73).add(calyx.mul(0.91)).add(stalk.mul(0.6)).add(soft)));
      c.addAssign(mix(C, tint, 0.27).mul(calyx).mul(crest.mul(0.24).add(0.22)).mul(openLight));
      c.mulAssign(float(1).sub(thin.mul(0.32).mul(float(1).sub(flow.z))));
      c.addAssign(vec3(0.48, 0.33, 0.23).mul(thin).mul(pow(cl(flow.z, 0, 1), 4)));
      c.addAssign(vec3(0.84, 0.34, 0.36).mul(underside).mul(gills.mul(0.34).add(0.15)).mul(openLight.mul(0.59).add(0.41)));
      c.addAssign(vec3(0.72, 0.39, 0.19).mul(border).mul(wrap.mul(0.38).add(0.17).add(scatter.mul(0.24)).add(crossRibs.mul(0.26))));
      c.addAssign(vec3(0.15, 0.037, 0.021).mul(ring));
      c.mulAssign(float(1).sub(valley.mul(0.28)));
      c.addAssign(vec3(1, 0.69, 0.45).mul(crest).mul(0.098).mul(openLight));
      c.addAssign(mix(pearl, vec3(1, 0.81, 0.68), 0.48).mul(fres).mul(openLight.mul(0.24).add(0.07)).mul(soft.mul(0.46).add(0.78)));
      c.addAssign(vec3(1, 0.87, 0.76).mul(gloss).mul(openLight.mul(0.46).add(0.54)));
      c.addAssign(vec3(0.98, 0.74, 0.56).mul(pow(max(0, dot(smoothN, back)), 4)).mul(fres).mul(0.43));
      const collar = float(rose).mul(float(1).sub(smoothstep(-0.992, -0.89, zone))), neck = C.mul(wrap.mul(0.71).add(0.52)).add(milk.mul(fres).mul(0.065));
      const fringe = smoothstep(0.57, 0.98, flow.z).mul(thin).toVar(), crownLight = pow(max(0, dot(smoothN, rigd([-0.72, 0.66, -0.28]))), 2).toVar();
      const gleam = pow(float(1).sub(facingN), 3.8).mul(crownLight.mul(0.72).add(0.28)).toVar(), warmIvory = vec3(1, 0.79, 0.61);
      c.addAssign(warmIvory.mul(fringe.mul(0.53).add(border.mul(0.095)).add(crossRibs.mul(0.18)).add(gleam.mul(0.26).mul(openLight))));
      c.addAssign(warmIvory.mul(rods.mul(0.145).add(lip.mul(0.125).mul(flesh)).add(septa.mul(0.28).mul(flesh)).add(ring.mul(0.19))));
      c.addAssign(vec3(0.98, 0.64, 0.45).mul(openLight.mul(0.55).add(0.21)).mul(calyx).mul(fres.mul(0.36).add(wrap.mul(0.22))));
      c.addAssign(vec3(0.81, 0.37, 0.31).mul(underside).mul(gills).mul(0.22));
      c.addAssign(vec3(0.94, 0.49, 0.25).mul(flesh).mul(openLight).mul(crownLight.mul(0.25).add(0.16)).mul(float(1).sub(mouth)));
      c.addAssign(vec3(0.74, 0.87, 1).mul(pow(shine, 55)).mul(0.2).mul(openLight));
      c.mulAssign(marble.sub(0.5).mul(0.27).mul(flesh).add(1).add(micro.sub(0.5).mul(0.11).mul(small)));
      /* grazing illumination across flutes and an absorptive pigment layer (the teal enamel bark) */
      const stem = stalk.mul(max(wood.mul(0.91), smoothstep(0.011, 0.06, diam))).toVar(), reach = smoothstep(0.05, 0.87, ao).toVar();
      const relief = cl(dot(skinN, key).mul(0.57).add(0.51).add(marble.sub(0.5).mul(0.29)).add(crest.mul(0.28)).sub(valley.mul(0.3)), 0, 1.25).toVar();
      const saturation = vec3(...(rose ? [1.15, 0.42, 0.71] : [1.38, 0.54, 0.27])), enamel = vec3(...(rose ? [0.93, 0.39, 0.83] : [0.32, 1.09, 1.03]));
      const source = mix(saturation, enamel, stem), lightBand = pow(max(0, dot(skinN, rigd([-0.84, 0.22, 0.52]))), 5).toVar();
      const velvet = cl(reach.mul(0.62).add(0.28).add(relief.mul(0.28)).add(clouds.sub(0.5).mul(0.22)), 0.17, 1.3);
      const density = pow(max(c, vec3(0.0001)), vec3(1.25)).mul(source).mul(velvet);
      c.assign(mix(c, density, 0.85));
      c.mulAssign(mix(float(1), relief.mul(0.51).add(0.32).add(lightBand.mul(0.24)), stem));
      c.addAssign(stem.mul(lightBand).mul(reach.mul(0.75).add(0.25)).mul(vec3(...(rose ? [0.51, 0.28, 0.58] : [0.48, 0.79, 0.6]))).mul(fibre.mul(0.68).add(0.56)));
      const streak = pow(max(0, dot(skinN, rigd([-0.71, 0.11, 0.69]))), 32);
      c.addAssign(vec3(0.79, 0.88, 1).mul(stem).mul(streak).mul(marble.mul(0.69).add(0.25)).mul(reach));
      c.addAssign(vec3(0.79, 0.94, 0.99).mul(stem).mul(sugar).mul(mix(0.53, 0.14, min(1, weather))).mul(reach));
      /* transmission at the growth seam (the signed shelf coordinate) */
      const flare = plate.mul(exp(zone.add(0.099).mul(zone.add(0.099)).mul(-36))), veinLight = pow(cos(atan(flow.y, flow.x.add(0.00001)).mul(31).add(zone.mul(6)).add(marble.mul(1.9))).mul(0.5).add(0.5), 3).toVar();
      const ember = vec3(1, 0.31, 0.063);
      c.addAssign(ember.mul(flare).mul(scatter.mul(0.8).add(0.41).add(veinLight.mul(0.59)).add(crossRibs.mul(0.5))));
      c.addAssign(warmIvory.mul(border).mul(gloss.mul(0.63).add(0.16).add(wrap.mul(0.25))));
      c.mulAssign(float(1).sub(border.mul(0.26).mul(float(1).sub(veinLight)).mul(micro.mul(0.21).add(0.79))));
      c.addAssign(vec3(0.49, 0.12, 0.044).mul(underside).mul(gills).mul(relief.mul(0.81).add(0.24)));
      c.addAssign(warmIvory.mul(flesh).mul(septa.mul(0.36).add(lip.mul(0.14))));
      c.addAssign(tint.mul(flesh).mul(pow(max(0, dot(smoothN, key)), 3)).mul(reach).mul(0.51));
      c.addAssign(warmIvory.mul(flesh).mul(sugar).mul(0.66));
      /* incandescent colour on the outermost portion of each filament */
      const bead = thin.mul(smoothstep(0.77, 0.96, flow.z)), calyxRim = calyx.mul(float(1).sub(thin)).mul(exp(flow.z.sub(0.54).mul(flow.z.sub(0.54)).mul(-120)));
      c.mulAssign(float(1).sub(thin.mul(0.52).mul(float(1).sub(fringe))));
      c.addAssign(vec3(3.2, 1.12, 0.19).mul(bead).add(vec3(0.86, 0.23, 0.044).mul(fringe)));
      c.addAssign(ember.mul(calyxRim).mul(wrap.mul(0.54).add(0.27)));
      c.addAssign(vec3(0.63, 0.39, 0.23).mul(gleam).mul(reach));
      c.addAssign(vec3(0.91, 0.83, 0.76).mul(pow(shine, 61)).mul(wet.mul(0.53).add(0.21)).mul(reach));
      c.assign(mix(c, neck.mul(enamel).mul(0.47), collar));
    });
    /* 342 to 348: the weathered bark's mottling */
    If(weather.greaterThan(0), () => {
      const grainLight = dot(n, rigd([-0.84, 0.5, 0.21])), mottling = cl(scab.mul(0.65).add(grainLight.mul(0.29)).sub(cleft.mul(0.47)).add(scaleLip.mul(0.23)), -0.68, 0.64);
      c.mulAssign(max(0.22, weather.mul(mottling).add(1)));
      c.addAssign(vec3(0.075, 0.052, 0.032).mul(weather).mul(scaleLip));
      c.assign(mix(c, c.mul(vec3(1.11, 0.94, 0.81)), cl(weather.mul(worn).mul(0.69), 0, 1)));
    });
    /* 349 to 370: the pearl layer (iridescence, curvature highlights, Fresnel rim) */
    const optics = vec3(U.iri, U.curv, U.fres);
    If(dot(optics, optics).greaterThan(0), () => {
      const nv = cl(dot(normalize(mix(smoothN, n, min(weather, 1).mul(0.52).add(0.16))), v), 0, 1).toVar();
      const openSky = smoothstep(0.04, 0.88, ao).mul(0.85).add(0.15).mul(sun.mul(0.56).add(0.44)).mul(float(1).sub(underside.mul(0.41))).toVar();
      const viewEdge = float(1).sub(nv).toVar(), schlick = pow(viewEdge, 5).mul(0.965).add(0.035), shoulder = pow(viewEdge, 1.52).mul(smoothstep(0, 0.24, nv));
      const coating = noise(q.mul(4.4)).mul(0.26).add(0.7).add(grain.mul(0.065)).add(micro.mul(0.03).mul(small)), opticalPath = sqrt(nv.mul(nv).mul(0.49).add(0.51)).mul(coating);
      const interference = cos(vec3(19.2, 23.1, 27.7).mul(opticalPath).add(vec3(3.1, 2.4, 1.9))).mul(0.5).add(0.5).toVar();
      const cool = mix(vec3(0.16, 0.76, 0.98), vec3(0.84, 0.24, 0.98), interference.x), filmHue = mix(cool, vec3(0.14, 1, 0.73), interference.y.mul(interference.z)).toVar();
      const filmAmount = optics.x.mul(openSky).mul(shoulder.mul(0.74).add(viewEdge.mul(0.085))).mul(wood.mul(0.32).add(0.88).add(border.mul(0.45))).toVar();
      c.assign(mix(c, c.mul(filmHue), cl(filmAmount.mul(0.67), 0, 0.78)).add(filmHue.mul(filmAmount)));
      const shaped = cl(curvature.mul(1.7), -1, 1), ridge = max(shaped, 0), recess = max(shaped.negate(), 0);
      const resolved = smoothstep(0.5, 2.4, diam.div(max(0.0001, w))), strength = optics.y.mul(float(1).sub(min(weather, 1).mul(0.65))).mul(resolved.mul(0.87).add(0.13)).toVar();
      c.mulAssign(float(1).sub(min(0.46, strength.mul(0.32).mul(recess))));
      const rimTint = mix(vec3(0.59, 0.91, 1), vec3(1, 0.72, 0.42), living.mul(0.48).add(0.34)).toVar();
      c.addAssign(rimTint.mul(strength).mul(ridge).mul(openSky).mul(sun.mul(0.3).add(0.09)));
      c.addAssign(mix(rimTint, filmHue, min(0.56, optics.x.mul(0.36))).mul(optics.z).mul(openSky).mul(schlick).mul(sun.mul(0.49).add(0.37).add(upper.mul(0.24))));
    });
    /* 371 to 374: compress by peak intensity to keep the hue in the highlights */
    if (reef) If(part.lessThan(5.5), () => { const hot = max(vec3(0), c.sub(0.59)); c.assign(min(c, vec3(0.59)).add(hot.div(hot.mul(1.52).add(1)))); });
    /* 375 to 377: the looks */
    c.assign(select(U.look.equal(0), c.mul(0.84).add(vec3(0.014, 0.019, 0.032).mul(upper)), c));
    c.assign(select(U.look.equal(2), vec3(0.67, 0.638, 0.592).mul(sun.mul(0.76).add(0.18).add(rim.mul(0.16))), c));
    c.assign(select(U.look.equal(3), c.mul(0.76).add(C.mul(0.26)), c));
    return c;
  })();
  /*
 * the skin is lit by the scene like every other organic skin: the shared skin block on a standard material (alien sheets, fronds), so the sun and
 * dividing by that studio's own light
 * under our sun it is the same surface in our light.
 * to the scene's sun (the rig below). Light through the soft coral (the cushions, polyps and membranes; never the bark) is the shared translucent block, lit per light, never alpha
 */
  const lW = normalize(U.rig.mul(vec3(...KEY))), A0 = vec3(...STUDIO_LIGHT.ambient), K0 = vec3(...STUDIO_LIGHT.key);
  const albedo = studio.div(A0.add(K0.mul(max(0, dot(T.normalWorld, lW))))).toVar();
  const softPart = smoothstep(2.4, 3, part).mul(float(1).sub(smoothstep(0.004, 0.06, diam)).mul(0.6).add(0.4));
  const LT = translucentNodes({ THREE, TSL }, { mode: 1, strength: 1, thinness: 0.8, sharpness: 2.5, wrap: 0.4, ambient: 0.2, tint: 0.45, colour: K.tipTint ?? '#ff8869', seed: K.seed ?? 1 }, { N: T.normalWorld, thick: smoothstep(0.004, 0.08, diam) });
  const LV = livingUniforms(T, K), LS = !newLook('coral studio') ? null : livingSkin(T, THREE, { kind: 'film', U: LV.U, size: U.height, along: curveu, bend: ao.sub(0.6), thin: softPart, part });
  const SK = skinNodes({ THREE, TSL }, { skinThrough: +(K.through ?? 0.5), skinRim: 0, skinCurve: 0, skinFilm: 0 }, { block: LT, base: albedo, rimK: 0, ...(LS ? { living: LS } : {}), scale: softPart, ao: smoothstep(0.04, 0.96, ao).mul(0.6).add(0.4), p: positionLocal, N: T.normalWorld });
  SK.install(m); if (LS) applyLiving(T, m, LS); shadowLean(TSL, m);   /* opaque, so its alpha is the constant 1 */
  /*
 * the rig follows the scene's sun: the scene's directional light (the shadow-casting one first: skin.js sunOf), read by the rig itself on every render, so it holds with shadows off too
 * (identity). Round 6: o.sun is only the fallback for a scene with no directional
 * light; setSun alone holds the rig
 */
  let manual = false; const at = new THREE.Vector3(), aim = new THREE.Vector3(), fall = o.sun ? (Array.isArray(o.sun) ? [+o.sun[0] || 0, +o.sun[2] || 0] : [+o.sun.x || 0, +o.sun.z || 0]) : null;
  const rigTo = (x, z) => { if (Math.hypot(x, z) < 1e-4) { U.rig.value.identity(); return; }
    const want = Math.atan2(z, x), have = Math.atan2(KEY[2], KEY[0]), a = have - want, c = Math.cos(a), s = Math.sin(a); U.rig.value.set(c, 0, s, 0, 1, 0, -s, 0, c); };
  /*
 * the scene a pass renders need not hold the sun (a meshlet batch's or an
 * occlusion pass's own scene), and with no light there the rig fell back to o.sun. The light is looked for in the pass's scene, then the drawn object's own root, then the page's scene
 * (lensHost, BUILD), and only then o.sun. seen: where the last update found it, for the page check
 */
  /*
 * the rig's value after a frame is whatever the LAST pass that drew the material left (three runs a RENDER update once per renderer.render call): a later pass of its
 * So seen also keeps what the rig held in the
 * last update whose light IS the page scene's sun (pageKey: the key's azimuth in degrees, pageN: how many): the page check reads that, never the leftover value
 */
  const seen = { from: null, at: 0, n: 0, light: null, pageKey: null, pageN: 0, pageAt: 0 }, rootOf = (o) => { let r = o; while (r?.parent) r = r.parent; return r ?? null; };
  const pageScene = () => globalThis.lensHost?.scene ?? globalThis.BUILD?.scene ?? null, keyV = new THREE.Vector3();
  const lightFor = (scene, object) => { let L = scene ? sunOf(scene) : null; if (L) return [L, 'scene']; const r = rootOf(object); if (r && r !== scene && r.isScene) { L = sunOf(r); if (L) return [L, 'root']; }
    const g = pageScene(); if (g && g !== scene && g !== r) { L = sunOf(g); if (L) return [L, 'page']; } return [null, null]; };
  U.rig.onRenderUpdate(({ scene, object } = {}) => { if (manual) return; const [L, from] = lightFor(scene, object); seen.n++; seen.at = performance.now(); seen.from = from ?? (fall ? 'fallback' : 'studio');
    if (!L) { seen.light = null; if (fall) rigTo(...fall); else U.rig.value.identity(); return; }
    L.getWorldPosition(at); if (L.target) L.target.getWorldPosition(aim); else aim.set(0, 0, 0); rigTo(at.x - aim.x, at.z - aim.z); seen.light = L.uuid;
    const g = pageScene(); if (g && sunOf(g) === L) { keyV.set(KEY[0], KEY[1], KEY[2]).applyMatrix3(U.rig.value); seen.pageKey = (Math.atan2(keyV.z, keyV.x) * 180) / Math.PI; seen.pageN++; seen.pageAt = seen.at; } });
  const setSun = (d) => { manual = true; rigTo(+d?.[0] || 0, +d?.[2] || 0); };
  if (fall) rigTo(...fall);
  const set = (k = {}) => { LV.set(k); if (k.height !== undefined) U.height.value = Math.max(0.01, +k.height); if (k.bakedBark !== undefined) U.baked.value = +k.bakedBark; if (k.pore !== undefined) U.pore.value = +k.pore; if (k.barkAmount !== undefined) U.bark.value = +k.barkAmount; if (k.iridescence !== undefined) U.iri.value = +k.iridescence;
    if (k.curvatureLight !== undefined) U.curv.value = +k.curvatureLight; if (k.fresnel !== undefined) U.fres.value = +k.fresnel; if (k.look !== undefined) U.look.value = Math.max(0, LOOKS.indexOf(k.look)); if (k.through !== undefined) SK.set({ skinThrough: +k.through }); };
  Object.defineProperty(m.userData, 'breakup', { enumerable: false, configurable: true, value: { U, has: undefined, set } });
  m.userData.coralStudio = { reef, U, setSun, skin: SK };
  { const R = { U, KEY, name: m.name, seen }; RIGS.add(R); m.addEventListener('dispose', () => RIGS.delete(R)); }   /* the page check reads every live rig (hybrid/page-test.js rigFollowsSun) */
  return m;
}
