// The facade material (TSL, WebGPU): what a wall, a window, a roof and an awning look like, as a function of the numbers the generator wrote on the vertices (kind and palette, building seed, bay width, floor height, bays along the wall and floors up it) and of world position. Nothing is a texture. Techniques follow the shared world shaders (sdk/src/shaders-world.js: brick, concrete, facade-windows, glass-curtain-wall, weathering): cells of masonry with joints and a height field that bumps the normal, grime that collects under sills and in corners, rain streaks, rooms behind the glass drawn by interior mapping. wall brick (running bond, per-brick tone, recessed mortar), ashlar blocks, cast concrete panels with seams, plaster, glass and steel; one cell pattern, parameters per palette weather sill streaks, rain streaks, splash at the foot, dirt in the corners from the AO, wet darkening, the `weather` hook windows frames, reveals, mullions, a room behind every pane (interior mapping: unused while there is no atlas texture tiers `rooms: false` (phone) draws the old cheap interior gradient; `detail: false` drops the masonry height field
import { swatch, roleSurface } from '../shading/library.js';
import { onPalette } from '../shading/palette.js';
import { archSurface, archLit, reflEnv } from '../shading/arch-surface.js';
import { snowOver } from './snow.js';
import { tileTextures, decalsOf, LOOKS } from '../detail/index.js';
import { stoneSet, stoneTap, FACADE_STONES } from '../recipes/kit/stone-photo.js';
// the rubble walls' stone: the coursed-rubble tile at 5 mm a pixel (a barn wall is seen from a few metres; about a quarter of the cost of the close-up tile), and the decals' palette for Dales gritstone: almost none of the lane's pale crust, fewer lichens
const RUB_RES = 200, RUB_PALETTE = { ...LOOKS['dales-lane'].palette, crustShare: -0.45, crust: [0.42, 0.41, 0.37], lichenShare: 0.5, moss: [0.045, 0.06, 0.02], mossLit: [0.11, 0.14, 0.045] };

/** the facade asks a stack for colour only (its own height field bumps the normal): the layers that paint, without the bump layers, colour layers of no effect (amount 0, a white ramp) and what only they read */
const WHITE = /^#f{6}$/i;
function colourOnly(st) {
  const keep = new Set(), L = st.layers ?? [], paints = (x) => x.target === 'color' && x.amount !== 0 && !(x.ramp && x.ramp.every((r) => WHITE.test(r[1])));
  for (const x of L) if (paints(x)) { keep.add(x.name); if (x.from) keep.add(x.from); if (x.mask) keep.add(x.mask); }
  return { ...st, bump: undefined, layers: L.filter((x) => keep.has(x.name)) };
}
/** the palette ripple's uniforms on the look (palFrom: the slots before the switch; palRip: x, z, radius, width) and the listener that runs it: setPalette(p, { at: [x, z], radius, ms })
 *  copies the old slots, then grows the ring from `at` over `ms` (eased in and out); without `at`, or under reduced motion, the swap is at once */
function rippleOf(THREE, TSL, U) {
  if (U.palRip) return; const n = U.palTab.array.length;
  U.palFrom = TSL.uniformArray(Array.from({ length: n }, (_, i) => U.palTab.array[i].clone()), 'vec4'); U.palRip = TSL.uniform(new THREE.Vector4(0, 0, 1e9, 8));
  let prev = U.palTab.array.map((v) => v.clone()), run = 0;
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, raf = globalThis.requestAnimationFrame?.bind(globalThis);
  onPalette((pal, o = {}) => {
    const now = U.palTab.array.map((v) => v.clone()); for (let i = 0; i < n; i++) U.palFrom.array[i].copy(prev[i]); prev = now; const id = ++run;
    if (!o.at || RM || !raf) { U.palRip.value.z = 1e9; return; }
    const R = o.radius ?? 180, ms = o.ms ?? 2600, w = o.width ?? 9, t0 = performance.now(); U.palRip.value.set(o.at[0], o.at[1], 0, w);
    const step = () => { if (id !== run) return; const k = Math.min(1, (performance.now() - t0) / ms), e = k * k * (3 - 2 * k); U.palRip.value.z = k >= 1 ? 1e9 : e * (R + w); if (k < 1) raf(step); };
    raf(step);
  });
}

export function createFacade(C) {
  const { THREE, TSL, U, A, vis, aoAt, litS, fog, skyEnv, nightK, sstep, h12, vn2, L, pick, pix, mkMat, lamps, atlas, weather, rooms = true, detail = true, stonePhoto = null } = C;
  const { float, vec2, vec3, vec4, mix, clamp, step, fract, floor, abs, max, min, pow, exp, sin, dot, normalize, cross, length, reflect, select, sign, positionWorld, cameraPosition, dFdx, dFdy, time, Fn, atan } = TSL;
  const facade = mkMat(), RUB = detail ? tileTextures(THREE, 'coursed-rubble', { res: RUB_RES }) : null;
  // the photo stone's two sets (kit/stone-photo.js; lazy: they fill when the files arrive, never on the phone tier or with stonePhoto false) and the page's knobs U.stonePh: x how strong, y the scale (1: the set's own metres), z its relief, w unused;
  const PH = detail && stonePhoto !== false ? { rough: stoneSet(THREE, TSL, stonePhoto?.rough ?? FACADE_STONES.rough), dressed: stoneSet(THREE, TSL, stonePhoto?.dressed ?? FACADE_STONES.dressed) } : null;
  if (PH && !U.stonePh) U.stonePh = TSL.uniform(new THREE.Vector4(stonePhoto?.mix ?? 0.5, stonePhoto?.scale ?? 1, stonePhoto?.relief ?? 1, 0));
  rippleOf(THREE, TSL, U);
  // colours by the Library's role: the white wall is plaster:white, terracotta roofs roof:tiles, straw roofs roof:thatch, each its material's swatch (one facade shader for every building, so the patterns stay the facade's own; each building already varies its tone by its seed). A role with no material keeps the colour written here.
  const RS = (role, r, g, b) => { const c = swatch(role); return c ? L(c[0], c[1], c[2]) : L(r, g, b); };
  facade.colorNode = Fn(() => {
    const iv = A.info.mul(255).add(0.5).floor(), kind = floor(iv.x.div(32)), style = iv.x.sub(kind.mul(32)), bayW = A.info.z.mul(4).add(2), floorH = A.info.w.mul(2.5).add(2.5), seed = A.info.y.mul(255).add(0.5).floor().mul(0.00392157).toVar('bSeed');   // a variable written here, at the top. The seed as an exact byte: an interpolated varying differs in the last bits from pixel to pixel, and a hash of it turns that into speckle
    const P = positionWorld, Ng = normalize(A.cn.xyz).toVar(), V = normalize(P.sub(cameraPosition)).toVar(), px = pix(P).toVar(), sh = vis(P, Ng), aoK = aoAt(P), Fr0 = float(0.04).add(float(0.96).mul(pow(float(1).sub(max(dot(Ng, V.negate()), 0)), 5)));
    // Library materials by slot: wall kind 7 parts, white blank or banded masonry (marble), copper, slate and painted roofs draw with their role's Library stack (marble, lime-wash, copper to verdigris, slate), each evaluated once in its own branch; painted lime goes through the plaster branch below
    const AX = archSurface({ THREE, TSL, L, kind, style, P, Ng, px, seed, detail });
    // coloured plaster: style numbers 8..31 are slots of the page's palette (sdk/src/shading/palette.js): The colour is the paint itself, so the house only drifts gently around it (palSpread), where the facade's own palettes vary by 18 %. A palette switch with a place (setPalette(p, { at })) repaints in a ripple from there: inside the ring the new slot colours, outside the old ones, a faint light line on the front.
    const isPal = style.greaterThan(7.5), si = clamp(style.sub(8), 0, 23).toInt(), rd = length(P.xz.sub(U.palRip.xy)), notYet = sstep(U.palRip.z.sub(U.palRip.w), U.palRip.z, rd), crest = sstep(U.palRip.w.mul(0.5), 0.0, abs(rd.sub(U.palRip.z.sub(U.palRip.w.mul(0.5)))));
    const palC = mix(U.palTab.element(si).xyz, U.palFrom.element(si).xyz, notYet).mul(float(1).add(crest.mul(0.14)));
    const seedI = seed.mul(255), sd2 = h12(vec2(seedI, 3.7)).toVar('sd2'), hueD = h12(vec2(seedI, 17.3)).sub(0.5).mul(2).mul(U.palSpread), palW = palC.mul(vec3(float(1).add(hueD), float(1), float(1).sub(hueD))), tint = select(isPal, float(1).add(sd2.sub(0.5).mul(3).mul(U.palSpread)), float(0.82).add(sd2.mul(0.36))), dirt = float(0.25).add(h12(vec2(seedI, 9.1)).mul(0.6));
    // the coloured wall is the Library's plaster stack painted with the slot colour (plaster:coloured: pits, stains, the paint chalking with age and chipping to the lime where care is low), one shader for
    // every building; its age and care come from the building's seed. Only painted pixels run the stack (a branch per building, so brick and glass pay nothing); no derivatives inside the branch:
    // the stack filters its octaves by the facade's own pixel footprint (px, computed outside), and very far away it settles to the paint's own colour.
    const paintC = select(AX.paint, AX.paintTint, palW.mul(tint)).toVar('paintC'); let plasterA = paintC, plasterR = null;
    if (detail) {
      const pa = vec3(paintC).toVar('plasterA'), pr = float(0.9).toVar('plasterR'), sdV = seedI.toVar('seedV');
      TSL.If(isPal.or(AX.paint), () => {
        const R = roleSurface({ THREE, TSL }, 'plaster:coloured', { tint: paintC, age: mix(float(0.1), float(0.6), h12(vec2(sdV, 51.3))), care: float(0.98).sub(pow(h12(vec2(sdV, 52.9)), 3).mul(0.42)), seed: h12(vec2(sdV, 61.7)), p: P, n: Ng, filter: true, footprint: px, reshape: colourOnly });
        if (R?.color) pa.assign(R.color); if (R?.roughness) pr.assign(R.roughness);
      });
      plasterA = mix(pa, paintC.mul(0.94), sstep(0.25, 0.8, px)); plasterR = pr;
    }
    // palette: 0 brick, 1 concrete, 2 glass and steel, 3 plaster, 4 pastel, 5 dark brick, 6 sandstone, 7 white modern sandstone at a low tone turns to grey gritstone and limestone, at a high one the warm Tuscan sandstone as before
    const pastel = mix(mix(vec3(0.62, 0.8, 0.74), vec3(0.88, 0.64, 0.6), step(0.33, sd2)), vec3(0.9, 0.82, 0.58), step(0.66, sd2));
    // concrete (palette 1, with look.setMaterials({ weathered })): each building is off-white, beige or grey, a little different from its neighbour brick (palette 0) by the Library's role masonry:brick when it has a material, its hue following the building's tone (the seed is picked by tone): a deep red-brown at 0, Siena's warm orange-tan at 1
    const brickC = mix(RS('masonry:brick', 0.55, 0.27, 0.2), L(0.7, 0.45, 0.31), sstep(0.35, 0.95, sd2));
    const concrete = mix(mix(L(0.8, 0.78, 0.72), L(0.72, 0.66, 0.54), step(0.33, sd2)), L(0.55, 0.55, 0.53), step(0.66, sd2)), baseOwn = pick(style, [brickC,mix(L(0.56, 0.56, 0.55), concrete, U.weathered), L(0.2, 0.25, 0.3), L(0.78, 0.7, 0.55), pastel, L(0.36, 0.22, 0.19), mix(L(0.5, 0.49, 0.45), L(0.68, 0.57, 0.42), sstep(0.12, 0.62, sd2)), RS('plaster:white', 0.84, 0.84, 0.82)]);
    // the old town's render: each house its own of sand ochre, cream, salmon, yellow and now and then a deep red, never the mint of pastel Round 6 (every house drew one cream on the GPU though the bytes differ per house): the hue hash and the colour are variables written once at the top of the shader, the choice arithmetic masks, never a select over a hash. deep red, salmon, ochre, yellow and cream, the red a little more often than before
    const hp = h12(vec2(seedI, 83.1)).toVar('plHue'), s1 = step(0.28, hp), s2 = step(0.48, hp), s3 = step(0.68, hp), s4 = step(0.84, hp);
    const oldPl = L(0.82, 0.66, 0.44).add(L(0.82, 0.78, 0.68).sub(L(0.82, 0.66, 0.44)).mul(s1)).add(L(0.78, 0.56, 0.43).sub(L(0.82, 0.78, 0.68)).mul(s2)).add(L(0.85, 0.71, 0.42).sub(L(0.78, 0.56, 0.43)).mul(s3)).add(L(0.62, 0.3, 0.21).sub(L(0.85, 0.71, 0.42)).mul(s4)).toVar('oldPl');
    const oldPlF = step(3.5, kind).mul(step(kind, 6.5)).mul(float(1).sub(step(0.5, abs(style.sub(3)))).add(float(1).sub(step(0.5, abs(style.sub(4))))));
    const base = mix(mix(baseOwn, oldPl, oldPlF), palW, select(isPal, float(1), float(0))).toVar('baseColour');
    const brickM0 = style.equal(0).or(style.equal(5)), blockM0 = style.equal(6), panelM = style.equal(1).or(style.equal(7)).and(AX.marbleW.not()), glassSt = style.equal(2), modern = style.equal(7);
    // ---- the facade grid: bays along the wall, floors up it
    const c = A.fuv, ci = floor(c), f = fract(c), ground = ci.y.lessThan(0.5), u = c.x.mul(bayW), vy = P.y;
    // ---- the old town (wall kind 4). sdk/src/city/old-facade.js has the same integers, so the kit's frames, shutters and doors land on these holes: narrow openings in an uneven rhythm (shifted, sills at
    // different heights, a blank bay here and there), round heads on some houses, a ground floor of a shop arch, small barred windows high up and blank wall, never shop glass
    // wall kind 5 (blank) is the old wall with every opening shut: the masonry of a church or a tower, whose openings are parts (landmarks.js); no floor bands, pilasters or window average on it
    const bandB = kind.equal(6), blankB = kind.equal(5).or(bandB), blankF = select(blankB, float(1), float(0)), oldB = kind.equal(4).or(blankB), oldF = select(oldB, float(1), float(0)), sB = floor(A.info.y.mul(255).add(0.5)), md = (a, n) => a.sub(floor(a.div(n)).mul(n)), nob = ci.y.equal(1);
    const gM = md(ci.x.mul(3).add(sB.mul(7)), 5), gArch = gM.lessThan(0.5), gSmall = gM.greaterThan(0.5).and(gM.lessThan(2.5)), archMode = md(sB, 3);
    const blindO = select(ground, gM.greaterThan(2.5), md(ci.x.mul(5).add(ci.y.mul(11)).add(sB.mul(3)), 7).lessThan(0.5)), shut = oldB.and(blindO).or(blankB);
    const jx = select(ground, float(0), md(ci.x.mul(7).add(ci.y.mul(3)).add(sB.mul(5)), 5).sub(2).mul(0.07)), jy = md(ci.x.mul(3).add(ci.y.mul(7)).add(sB), 4).sub(1.5).mul(0.06);
    const oW = select(ground, select(gArch, min(bayW.mul(0.5), 1.5), bayW.mul(0.26)), bayW.mul(select(nob, float(0.36), float(0.33))));
    const oH = select(ground, select(gArch, floorH.mul(0.78), floorH.mul(0.26)), floorH.mul(select(nob, float(0.58), float(0.5))));
    const oS = select(ground, select(gArch, float(0), floorH.mul(0.5)), floorH.mul(select(nob, float(0.2), float(0.24))).add(jy)), oArch = select(ground, gArch, archMode.equal(2).or(archMode.equal(1).and(nob)));
    const winW = select(oldB, oW, select(ground, bayW.mul(0.82), select(glassSt, bayW.mul(0.95), select(modern, bayW.mul(0.9), bayW.mul(0.56))))), winH = select(oldB, oH, select(ground, floorH.mul(0.68), select(glassSt, floorH.mul(0.8), select(modern, floorH.mul(0.52), floorH.mul(0.46))))), sill = select(oldB, oS, select(ground, float(0.42), select(glassSt, floorH.mul(0.1), floorH.mul(0.3))));
    const lx = f.x.sub(0.5).mul(bayW).sub(select(oldB, jx, float(0))), ly = f.y.mul(floorH), dx = winW.mul(0.5).sub(abs(lx)), dy = min(ly.sub(sill), sill.add(winH).sub(ly)), aa = px.mul(1.1).add(0.002);
    const rA = winW.mul(0.5), yc = sill.add(winH).sub(rA), dRound = min(rA.sub(length(vec2(lx, max(ly.sub(yc), 0)))), ly.sub(sill)), d = select(shut, float(-1), select(oldB.and(oArch), dRound, min(dx, dy)));
    // the old town's base: dressed stone over the whole ground floor of one house in three, a plinth of it under the others; the old town's sandstone keeps the coursed blocks with a stronger stone-to-stone tone the banded wall: in every five courses of 0.3 m blocks three of the palette's own and two of its contrast (a dark green-black marble on a light wall, a light stone on brick); a light wall is dressed blocks in both bands, its white a warm aged marble
    const altB = bandB.and(md(floor(vy.div(0.314)), 5).greaterThan(2.5)), altF = select(altB, float(1), float(0));
    const stoneB = oldB.and(ground).and(md(sB, 3).lessThan(0.5).and(blankB.not()).or(ly.lessThan(0.85))), stoneF = select(stoneB, float(1), float(0)), brickM = brickM0.and(stoneB.not()).and(altB.not()), blockM = blockM0.or(stoneB).or(altB).or(bandB.and(brickM0.not())).or(AX.marbleW), rub = oldB.and(blockM0).and(stoneB.not());
    const inside = sstep(aa.negate(), aa, d), glassM = inside.mul(sstep(float(0.08).sub(aa), float(0.08).add(aa), d)), mull = step(abs(lx), 0.028).mul(step(1.5, winW)).mul(float(1).sub(oldF)), glassPane = glassM.mul(float(1).sub(mull)), frameM = inside.sub(glassPane);
    const outside = d.negate().max(0), reveal = sstep(0.2, 0.0, outside).mul(float(1).sub(inside)), band = sstep(0.16, 0.0, f.y.mul(floorH)).mul(float(1).sub(glassSt)).mul(float(1).sub(blankF)), pil = sstep(0.2, 0.0, abs(lx).sub(bayW.mul(0.5).sub(0.18))).mul(float(1).sub(glassSt)).mul(float(1).sub(blankF));

    // ---- the wall: one cell pattern (brick / ashlar / panels / none), joints, per-cell tone, a height field
    const cw = select(stoneB, float(0.9), select(brickM, float(0.215), select(blockM, float(0.62), select(panelM, float(2.4), float(1.0))))), chh0 = select(stoneB, float(0.42), select(brickM, float(0.065), select(blockM, float(0.3), select(panelM, float(1.2), float(1.0)))));
    const gap0 = select(stoneB, float(0.02), select(brickM, float(0.011), select(blockM, float(0.014), select(panelM, float(0.014), float(0.0))))), bond = select(brickM.or(blockM), float(0.5), float(0.0));
    const rowf = vy.div(chh0.add(gap0)), row0 = floor(rowf), odd = fract(row0.mul(0.5)).mul(2), cwE = cw, uc = u.div(cwE.add(gap0)).add(odd.mul(bond)), cellX0 = floor(uc), fx = fract(uc), fyv = fract(rowf);
    const dxm0 = min(fx, float(1).sub(fx)).mul(cwE.add(gap0)), dym0 = min(fyv, float(1).sub(fyv)).mul(chh0.add(gap0)), aaJ = px.mul(1.2).add(0.0004);
    // coursed rubble: stones of jittered length in 0.26 m courses, one in three split into two thin ones, wide dark joints, a strong stone-to-stone tone. masonry.js's random coursing, its hashes plain arithmetic outside any select
    const rubW = blankB.or(kind.equal(0)).and(blockM0).and(ci.x.greaterThan(511.5)), rH = float(0.26), rRow = floor(vy.div(rH)), rFy = vy.sub(rRow.mul(rH)), rP = float(0.44), rx = u.add(h12(vec2(rRow, 7.1)).mul(rP)), rJa = float(0.13);
    const rjt = (k) => h12(vec2(k, rRow.add(3.3))).sub(0.5).mul(2).mul(rJa), rk0 = floor(rx.div(rP)), rbl = rk0.mul(rP).add(rjt(rk0)), rbr = rk0.add(1).mul(rP).add(rjt(rk0.add(1)));
    const rkk = select(rx.lessThan(rbl), rk0.sub(1), select(rx.greaterThan(rbr), rk0.add(1), rk0)), rL = rkk.mul(rP).add(rjt(rkk)), rR = rkk.add(1).mul(rP).add(rjt(rkk.add(1)));
    const rSplit = step(h12(vec2(rkk.add(5.3), rRow.add(1.7))), 0.34), rHalf = step(rH.mul(0.5), rFy).mul(rSplit), rDy = min(min(rFy, rH.sub(rFy)), mix(float(9), abs(rFy.sub(rH.mul(0.5))), rSplit));
    const dxm = select(rubW, min(rx.sub(rL), rR.sub(rx)), dxm0), dym = select(rubW, rDy, dym0), gap = select(rubW, float(0.032), gap0), chh = select(rubW, float(0.2), chh0), cellX = select(rubW, rkk.mul(2).add(rHalf), cellX0), row = select(rubW, rRow, row0);
    const mortar = float(1).sub(sstep(gap.mul(0.5).sub(aaJ), gap.mul(0.5).add(aaJ), min(dxm, dym))).mul(step(0.0001, gap));
    const cellId = vec2(cellX.add(seedI.mul(7.3)), row), ch1 = h12(cellId), ch2 = h12(cellId.add(vec2(13.7, 5.1)));
    const tone = float(1).add(ch1.mul(2).sub(1).mul(select(rubW, float(0.3), select(brickM, float(0.24), select(rub.or(stoneB), float(0.2), select(blockM, float(0.12), float(0.045))))))), warmV = mix(vec3(1.0, 0.94, 0.88), vec3(0.93, 1.0, 1.04), ch2);   // brick-to-brick tone and a little hue
    const near = sstep(chh.mul(0.55), chh.mul(0.2), px), nearG = sstep(0.05, 0.012, px);             // the cells are drawn while they are bigger than ~2 pixels; the grain only close up
    const grain = vn2(vec2(u.mul(34), vy.mul(34))).mul(nearG).mul(0.5).add(vn2(vec2(u.mul(7), vy.mul(7))).mul(0.5)), stain = vn2(vec2(u.mul(0.35).add(seedI), vy.mul(0.18)));      // fine pits and large soft blotches
    const mortarCol = select(rubW, base.mul(0.42), select(panelM, base.mul(0.62), vec3(0.58, 0.56, 0.52).mul(tint))), mortarShare = select(rubW, float(0.16), select(brickM, float(0.1), select(blockM, float(0.045), select(panelM, float(0.02), float(0)))));
    const bandK = sstep(0.4, 0.15, px), contrast = select(brickM0, L(0.76, 0.72, 0.62), L(0.13, 0.15, 0.13));      // a band under ~2 pixels fades to the mean of the two
    const baseW = select(stoneB, L(0.74, 0.68, 0.58), mix(select(bandB.and(brickM0.not()), base.mul(vec3(0.97, 0.93, 0.85)), base), contrast, select(bandB, altF.mul(bandK).add(float(1).sub(bandK).mul(0.4)), float(0))));
    const wallA = vec3(mix(baseW.mul(tint).mul(tone).mul(warmV), mortarCol, mortar.mul(near)).mul(float(0.9).add(grain.mul(0.2))).mul(float(0.94).add(stain.mul(0.12)))).toVar('wallA');
    wallA.assign(mix(wallA, baseW.mul(tint).mul(float(1).sub(mortarShare)).mul(float(0.9).add(stain.mul(0.1))), float(1).sub(near)));       // far: the average of the pattern
    // coursed rubble with detail: the stone is sdk/src/detail's coursed-rubble tile (Dales stones laid one by one, each its own tone, a few iron-warm, the lime recessed and dark in its cavities; its mips settle it to the wall's mean far off), and the weathering is decalsOf's, placed where it collects (the pale crust on the faces, lichen discs, soot under the ledges, moss in the low joints, streaks from the top, damp at the foot) instead of the triplanar patches below that read as camouflage. The textures are read outside the branch (their mips need the screen derivatives); the decals run only on rubble pixels
    const wCode = floor(A.cn.w.mul(127).add(0.5)).max(0), wHi = floor(wCode.div(8)), wA = wHi.div(15), wD = wCode.sub(wHi.mul(8)).div(7), wAge = sstep(0.3, 0.88, wA).toVar('wAge');   // the age pass's numbers (below)
    // ---- the photo stone: every stone wall (its blocks, the old town's stone base, rubble) and the stone boxes (quoins, copes, kneelers, footings) take a CC0 photo set's grain over our own courses, joints and tones: rough stone (rubble, a grey stone's blocks) the gritstone, dressed stone (warm ashlar, the stone base, travertine) the pitted limestone. It is laid in the face's own metres (along the wall and up it, the plan on a top), so a box with no facade coordinates takes it too; each dressed block is another piece of the photo (an offset by its cell); per building its own scale (the seed), its grain and pits deeper with its age, its hollows darker when it is damp. One tap of each texture in a branch with the gradients taken outside it, so only stone pixels pay and the mips hold across the offsets; far off the mips settle it to 1 each stone its own piece, its own way up: a dressed block is turned and mirrored by its cell's hash; a rubble stone by its own tone (the coursed-rubble tile's tone channel is one value per stone, read once here and again below for the stone's colour)
    const rubT = RUB ? TSL.texture(RUB.t1, vec2(u, vy).div(vec2(RUB.tile.tileW, RUB.tile.tileH))) : null, stoneK = rubT ? rubT.z : float(0);
    const phMul = vec3(1, 1, 1).toVar('phMul'), phH = float(0.5).toVar('phH'), phOnF = float(0).toVar('phOn');
    if (PH && PH.rough && PH.dressed) {
      const phOn = kind.lessThan(0.5).or(oldB).and(blockM0.or(stoneB).or(rubW)).and(isPal.not()).and(AX.marbleW.not()).and(U.stonePh.x.greaterThan(0.001)), dressed = stoneB.or(rubW.not().and(sd2.greaterThan(0.4))).toVar('phDressed');      // strength 0 skips the branch: no tap paid
      const nh2 = normalize(vec2(Ng.x, Ng.z).add(vec2(0.0001, 0))), alongW = P.x.mul(nh2.y.negate()).add(P.z.mul(nh2.x)), topF = abs(Ng.y).greaterThan(0.7);
      const phS = U.stonePh.y.mul(float(0.82).add(h12(vec2(seedI, 91.7)).mul(0.36))), uvW = select(topF, P.xz, vec2(alongW, P.y)).div(phS).toVar('phUV');
      const phSz = select(dressed, float(PH.dressed.size), float(PH.rough.size)), gx = dFdx(uvW).div(phSz).toVar('phGx'), gy = dFdy(uvW).div(phSz).toVar('phGy'), cellOff = select(rubW, vec2(stoneK.mul(17.3), fract(stoneK.mul(41.7)).mul(9.1)), vec2(ch1, ch2).mul(7.3)).toVar('phOff');
      const phRot = select(rubW, stoneK.mul(37.7), h12(cellId.add(vec2(31.1, 7.7))).mul(6.2832)).toVar('phRot'), phMir = select(rubW, step(0.5, fract(stoneK.mul(53.3))), step(0.5, h12(cellId.add(vec2(3.3, 19.9))))).mul(2).sub(1).toVar('phMir');
      const kPh = U.stonePh.x.mul(float(0.72).add(wAge.mul(0.28))).toVar('phK'), damp = wD.toVar('phDamp');
      phOnF.assign(select(phOn, float(1), float(0)));
      TSL.If(phOn, () => {
        TSL.If(dressed, () => { const T = stoneTap(TSL, PH.dressed, uvW.div(PH.dressed.size).add(cellOff), gx, gy, kPh, { rot: phRot, mirror: phMir }); phMul.assign(T.mul); phH.assign(T.h); })
          .Else(() => { const T = stoneTap(TSL, PH.rough, uvW.div(PH.rough.size).add(cellOff), gx, gy, kPh, { rot: phRot, mirror: phMir }); phMul.assign(T.mul); phH.assign(T.h); });
        phMul.assign(phMul.mul(float(1).sub(damp.mul(sstep(0.48, 0.2, phH)).mul(0.18))));      // damp lies in the hollows
      });
      wallA.assign(wallA.mul(phMul));
    }
    let rubH = null;
    if (RUB) {
      const ruv = vec2(u, vy).div(vec2(RUB.tile.tileW, RUB.tile.tileH)), r1 = rubT, r2 = TSL.texture(RUB.t2, ruv), rMask = r1.y, rTone = r1.z, rCav = r1.w;
      const rWarm = sstep(0.55, 0.72, rTone).mul(float(1).sub(sstep(0.8, 0.95, rTone))), rStone = baseW.mul(tint).mul(float(0.74).add(rTone.mul(0.48))).mul(mix(vec3(1), vec3(1.1, 1.0, 0.84), rWarm.mul(0.7))).mul(phMul);      // the photo's grain on each stone, under the decals
      const rLime = base.mul(vec3(1.02, 1.0, 0.95)).mul(0.58).mul(mix(float(0.5), float(1), rCav)), rCol = mix(rLime, rStone, rMask).mul(mix(float(0.66), float(1), rCav)).toVar('rubC');
      const rAge = wA.max(0.3), rWet = wD, ledge = r2.z, spots = r2.w, rSeed = vec2(seedI.mul(1.37), seedI.mul(0.71));
      TSL.If(rubW, () => {
        const D = decalsOf(TSL, { color: rCol, mask: rMask, cav: rCav, ledge, spots, uvM: vec2(u, vy), above: P.y.max(0), top: float(5), U: { age: rAge, wet: rWet, care: float(1).sub(rAge.mul(0.55)), exposure: float(0.7), seed: rSeed }, P: RUB_PALETTE });
        rCol.assign(D.color);
      });
      wallA.assign(select(rubW, rCol, wallA)); rubH = r1.x.mul(RUB.tile.depth * 0.35).add(phH.sub(0.5).mul(rMask).mul(PH ? U.stonePh.z.mul(0.007) : 0)).mul(float(1).sub(sstep(0.02, 0.06, px)));
    }
    // a church's or a tower's bare brick far off: patches of brick from different firings, a metre or two across, which stay when the bricks have faded to their mean a marble wall (white blank or banded masonry): the Library's marble in every block, tinted green-black on the dark bands, each block a little its own, grime in the joints (far: the stack's own mean)
    wallA.assign(select(AX.marbleW.and(stoneB.not()), mix(AX.color.mul(float(1).add(ch1.sub(0.5).mul(0.08))), AX.color.mul(vec3(0.6, 0.58, 0.53)), mortar.mul(near)), wallA));
    // the firings wider apart, lime left in pale hazy patches, and the putlog holes Sienese towers keep (square holes of the scaffold, a row every 1.25 m, one every 1.2 m along it, some filled in); all arithmetic masks outside any select, the hash a plain sine
    const bkF = select(blankB.and(brickM), float(1), float(0)), fire = vn2(vec2(u.mul(0.8).add(seedI.mul(5.1)), vy.mul(1.4))), limeH = sstep(0.62, 0.86, vn2(vec2(u.mul(0.45).add(seedI), vy.mul(0.6)).add(4.1)));
    const plU = u.div(1.2).add(fract(floor(vy.div(1.25)).mul(0.37))), plC = vec2(floor(plU), floor(vy.div(1.25))), plKeep = step(fract(sin(plC.x.mul(12.9898).add(plC.y.mul(78.233)).add(seedI)).mul(43758.5453)), 0.7);
    const putlog = step(abs(fract(plU).sub(0.5)).mul(1.2), 0.065).mul(step(abs(fract(vy.div(1.25)).sub(0.5)).mul(1.25), 0.065)).mul(plKeep).mul(step(1.6, vy)).mul(sstep(0.07, 0.025, px));
    const bkMul = float(0.8).add(fire.mul(0.32)).add(vn2(vec2(u.mul(3.1), vy.mul(5.3))).mul(0.08));
    wallA.assign(mix(wallA, mix(wallA.mul(bkMul), L(0.72, 0.66, 0.58), limeH.mul(0.28)).mul(float(1).sub(putlog.mul(0.78))), bkF));
    wallA.assign(select(isPal.and(stoneB.not()), plasterA, wallA));       // a painted wall: the plaster stack instead of the cell pattern
    // the old town's wall: render worn through to the brick in patches (more low down), lime render left in patches on bare brick, and the brick arch over each opening: voussoirs round a round
    // head, a flat arch of upright bricks over a square one (Siena's brick shows even on a rendered or a stone wall; the kit's voussoirs stand in front of these close up)
    {
      // where render fails: first at the foot of the ground floor (rising damp, splash), below every sill where the water runs off, round the openings, under the eaves and in the corners (the AO), in big soft-edged areas with a dirty halo; how far it has gone is the house's age (the Age and Wear pass, wA; a house nothing aged reads as middle-aged). What shows is dull brick with old mortar and lime on it, or on one house in three rubble stone with courses of brick through it
      const plasterW = style.equal(3).or(style.equal(4)).or(isPal).and(stoneB.not()), plasterK = oldF.mul(select(plasterW, float(1), float(0))), opened = select(d.greaterThan(-0.5), float(1), float(0)), out0 = d.negate().max(0);
      const ageK = select(wA.greaterThan(0.01), wA, float(0.45)), eFoot = select(ground, sstep(floorH.mul(0.85), 0.05, ly), float(0)), below = sill.sub(ly);
      const eSill = step(abs(lx), winW.mul(0.5).add(0.15)).mul(sstep(1.3, 0.0, below)).mul(step(0.0, below)).mul(opened), eRing = sstep(0.5, 0.04, out0).mul(float(1).sub(inside)).mul(opened), eAO = float(1).sub(aoK).mul(1.6).min(1);
      const expo = eFoot.mul(0.75).add(eSill.mul(0.34)).add(eRing.mul(0.14)).add(eAO.mul(0.4)).min(1);
      const wearN = vn2(vec2(u.mul(0.42).add(sB.mul(1.7)), vy.mul(0.55))).mul(0.55).add(vn2(vec2(u.mul(1.7).add(3.1), vy.mul(1.7))).mul(0.3)).add(vn2(vec2(u.mul(7.5), vy.mul(7.5)).add(9.3)).mul(0.15));
      const wF = wearN.add(expo.mul(0.62)), thr = mix(float(1.05), float(0.62), ageK), bare = sstep(thr, thr.add(0.045), wF).mul(plasterK), halo = sstep(thr.sub(0.2), thr, wF).sub(bare).max(0).mul(plasterK);
      const bRf = vy.div(0.076), bRow = floor(bRf), bU = u.div(0.226).add(fract(bRow.mul(0.5))), bJ = min(min(fract(bU), float(1).sub(fract(bU))).mul(0.226), min(fract(bRf), float(1).sub(fract(bRf))).mul(0.076)), nearB = sstep(0.05, 0.015, px);
      const sRf = vy.div(0.24), sRow = floor(sRf), sU = u.div(0.38).add(h12(vec2(sRow, 4.7)).mul(0.6)), sJ = min(min(fract(sU), float(1).sub(fract(sU))).mul(0.38), min(fract(sRf), float(1).sub(fract(sRf))).mul(0.24));
      const hB = h12(vec2(floor(bU), bRow)), hS = h12(vec2(floor(sU), sRow)), mixedK = step(h12(vec2(seedI, 71.3)), 0.34).mul(step(0.22, fract(vy.div(1.1))));
      const brickE = mix(L(0.47, 0.35, 0.28).mul(float(0.8).add(hB.mul(0.4))), L(0.6, 0.57, 0.5), sstep(0.007, 0.004, bJ).mul(nearB)), stoneE = mix(L(0.5, 0.45, 0.37).mul(float(0.78).add(hS.mul(0.44))), L(0.5, 0.47, 0.41), sstep(0.02, 0.008, sJ).mul(nearB));
      const exposed = mix(mix(brickE, stoneE, mixedK), L(0.66, 0.62, 0.54), sstep(0.45, 0.8, vn2(vec2(u.mul(3.3), vy.mul(3.3)).add(1.7))).mul(0.35)).mul(float(1).sub(eFoot.mul(0.18)));      // lime and mortar left on it, the foot darker with damp
      const lime = sstep(0.75, 0.79, wearN).mul(oldF).mul(select(brickM0.and(stoneB.not()), float(0.55), float(0))).mul(float(1).sub(blankF));      // a church's or a tower's bare brick keeps no render
      const dirtyP = wallA.mul(float(1).sub(expo.mul(0.1).mul(plasterK))), haloC = mix(dirtyP, dirtyP.mul(vec3(0.8, 0.78, 0.74)), halo.mul(0.8));
      wallA.assign(mix(mix(haloC, exposed, bare), L(0.8, 0.75, 0.66).mul(float(0.85).add(grain.mul(0.15))), lime));
      const ringD = select(oArch, length(vec2(lx, max(ly.sub(yc), 0))).sub(rA), ly.sub(sill.add(winH))), ringW = select(ground, float(0.3), float(0.22));
      const ringM = oldF.mul(select(shut.or(ground.and(gSmall)), float(0), float(1))).mul(sstep(0.0, 0.01, ringD)).mul(sstep(ringW, ringW.sub(0.01), ringD)).mul(select(oArch, step(yc, ly), step(abs(lx), rA.add(0.1))));
      const vj = select(oArch, fract(atan(ly.sub(yc), lx).mul(rA.add(0.11)).div(0.115)), fract(lx.div(0.08))), vJ = sstep(0.14, 0.06, min(vj, float(1).sub(vj))).mul(sstep(0.04, 0.012, px));
      wallA.assign(mix(wallA, mix(brickC.mul(tint).mul(select(brickM0, float(0.84), float(1.0))), vec3(0.62, 0.58, 0.52), vJ), ringM));
    }
    // ---- age: every vertex carries its building's weathering (mesh.js weatherCode: wA how weathered, wD how damp; 0 for anything nothing aged, which draws as before). Stone and brick take soot-black crusts where the rain does not wash them, lichen in crusty spots (grey-green, yellow-orange where it is dry and sunny), moss on the tops of copings, through-stones, kneelers and sills and green algae at the foot where it is damp; render takes a little of each. A triplanar noise, so quoins and copings (boxes with no facade coordinates) age as the walls do; the fine spots fade to their mean far off. The roofs and the timber take theirs below (ageRoof, the timber's char)
    const nAb = abs(Ng), triN = (s, o) => vn2(vec2(P.z, P.y).mul(s).add(o)).mul(nAb.x).add(vn2(vec2(P.x, P.y).mul(s).add(o)).mul(nAb.z)).add(vn2(P.xz.mul(s).add(o)).mul(nAb.y)).div(nAb.x.add(nAb.y).add(nAb.z).max(0.01));
    const fineK = sstep(0.07, 0.02, px), mossC = mix(L(0.12, 0.19, 0.05), L(0.25, 0.31, 0.09), grain), licDry = float(1).sub(wD);
    const ageOn = (col, k, up) => {
      const big = triN(0.42, seedI.mul(0.37)), fin = triN(9.0, 7.3), fin2 = triN(1.3, 3.1);      // the first render read as camouflage (large hard patches): soot is now a soft wash, lichen small spots in colonies
      const soot = sstep(0.3, 1.05, big.add(wA.mul(0.15)).sub(wD.mul(0.1))).mul(wAge).mul(0.38).mul(k);
      const lic = mix(float(0.05), sstep(0.72, 0.78, fin.add(up.mul(0.08))).mul(sstep(0.35, 0.7, fin2)), fineK).mul(wAge).mul(float(0.5).add(licDry.mul(0.5))).mul(k);
      const licC = mix(L(0.64, 0.66, 0.57), L(0.8, 0.62, 0.26), sstep(0.5, 0.72, fin2).mul(licDry).mul(up.mul(0.5).add(0.5)));
      const moss = up.mul(sstep(0.32, 0.62, big.add(fin.mul(0.3)).sub(0.08))).add(exp(P.y.max(0).div(0.55).negate()).mul(sstep(0.35, 0.7, fin2)).mul(0.7)).mul(wAge).mul(wD.mul(0.7).add(0.3)).min(1).mul(float(0.4).add(k.mul(0.6)));
      return mix(mix(mix(col, L(0.2, 0.19, 0.18).mul(float(0.8).add(fin2.mul(0.4))), soot), licC.mul(float(0.85).add(fin.mul(0.3))), lic.mul(0.7)), mossC, moss.mul(0.8));
    };
    const upF = sstep(0.55, 0.9, Ng.y), masonK = select(blockM.or(brickM).or(rubW).or(stoneB).and(isPal.not()).and(AX.marbleW.not()), float(1), float(0.3)).mul(float(1).sub(select(glassSt, float(1), float(0))));
    const agedW = ageOn(wallA, masonK, upF); wallA.assign(RUB ? select(rubW, wallA, agedW) : agedW);      // at wAge 0 every term is 0 (the shared nodes are built here, outside any If, as they are used again below); rubble with detail has its decals
    // optional painted atlas: tile picked by the building's hash, repeated every tileM metres; mixed over the procedural wall
    if (atlas && atlas.texture) { const n = atlas.tiles, tile = floor(h12(vec2(seedI, 41.3)).mul(n)), cols = atlas.columns ?? n, tuv = vec2(fract(u.div(atlas.tileMetres ?? 6)), fract(vy.div(atlas.tileMetres ?? 6))), cellUV = vec2(tile.mod(cols).add(tuv.x).div(cols), floor(tile.div(cols)).add(float(1).sub(tuv.y)).div(Math.ceil(n / cols)));
      wallA.assign(mix(wallA, atlas.texture.sample(cellUV).rgb.mul(tint), U.atlasMix ?? 1)); }
    // height field (metres): the joints are recessed, the bricks pitted; bumps the normal through the screen-space derivatives. A brick or a block has rounded arrises: its face falls over the last 9 mm (brick) or 14 mm (stone) to the joint, so the light rolls round every edge
    const arris = sstep(gap.mul(0.5), gap.mul(0.5).add(select(rubW, float(0.035), select(brickM, float(0.009), float(0.014)))), min(dxm, dym)).mul(step(0.0001, gap)).add(float(1).sub(step(0.0001, gap)));     // rubble: rounded, pillowed stones
    const hgt0 = arris.mul(select(rubW, float(0.016), select(brickM, float(0.006), select(blockM, float(0.006), float(0.003))))).mul(near).add(grain.mul(0.0012).mul(nearG)).add(PH ? phH.sub(0.5).mul(phOnF).mul(U.stonePh.z.mul(0.005)).mul(sstep(0.03, 0.008, px)) : 0), hgt = rubH ? select(rubW, rubH, hgt0) : hgt0;      // + the photo's relief on stone, close up
    let N = Ng; if (detail) { const dPx = dFdx(P), dPy = dFdy(P), dHx = dFdx(hgt), dHy = dFdy(hgt), r1 = cross(dPy, Ng), r2 = cross(Ng, dPx), det = dot(dPx, r1), grad = sign(det).mul(dHx.mul(r1).add(dHy.mul(r2))); N = normalize(abs(det).mul(Ng).sub(grad.mul(1.2))); N = mix(N, Ng, glassSt.select(float(1), float(0))).toVar(); }
    const lit = (n, a) => litS(n, a, sh, aoK);

    // ---- weathering: sill streaks, rain streaks, splash at the foot, dirt in the corners, wet
    const sillDepth = sill.sub(ly).max(0), underSill = step(abs(lx), winW.mul(0.5).add(0.04)).mul(step(0.0, sill.sub(ly))).mul(float(1).sub(ground)).mul(float(1).sub(glassSt)).mul(float(1).sub(blankF)), nsl = vn2(vec2(u.mul(9), seedI.mul(3.1)));
    const sillStreak = underSill.mul(sstep(0.3, 0.8, nsl)).mul(exp(sillDepth.div(0.9).negate())).mul(dirt).mul(0.85).mul(sstep(0.04, 0.012, px).mul(0.6).add(0.4));
    // a blank wall has no windows to hang streaks from (the floor grid's streaks read as rows of dashes on San Domenico): long faint rain streaks down the whole wall instead
    const streak = select(blankB, sstep(0.62, 0.92, vn2(vec2(u.mul(1.3).add(seedI), vy.mul(0.05)))).mul(0.12).mul(dirt), sstep(0.55, 0.9, vn2(vec2(u.mul(2.2), vy.mul(0.35)))).mul(sstep(0.0, 0.5, ly.sub(sill.add(winH)).negate().add(0.3))).mul(0.2).mul(dirt.mul(1.4))), foot = sstep(0.0, 10, P.y).mul(0.3).add(0.7), splash = exp(P.y.max(0).div(0.7).negate()).mul(0.3).mul(dirt);
    // dark rain streaks hanging from the underside of every slab edge, longest on the dirty buildings, only on concrete, plaster and white walls
    const slabD = floorH.sub(ly).max(0), slabStreak = sstep(floorH.sub(1.6), floorH, ly).mul(exp(slabD.div(0.75).negate())).mul(sstep(0.35, 0.78, vn2(vec2(u.mul(7.5), seedI.mul(2.3).add(ci.y.mul(1.7)))))).mul(dirt).mul(select(panelM.or(style.equal(3)).or(style.equal(4)), float(1), float(0))).mul(float(1).sub(glassSt)).mul(U.weathered).mul(sstep(0.05, 0.012, px).mul(0.5).add(0.5));
    const cornerDirt = float(1).sub(float(1).sub(aoK).mul(0.55)).mul(float(1).sub(slabStreak.mul(0.5))), wetK = U.wet.mul(0.5).mul(float(1).sub(glassSt));
    let alb = wallA.toVar().mul(float(1).sub(band.mul(0.16))).mul(float(1).add(pil.mul(0.07))).mul(float(1).sub(streak)).mul(float(1).sub(sillStreak.mul(0.6))).mul(float(1).sub(splash)).mul(foot).mul(float(1).sub(reveal.mul(0.28))).mul(cornerDirt).mul(float(1).sub(wetK.mul(0.3)));
    let rough = select(brickM, float(0.86), select(panelM, float(0.72), select(blockM, float(0.8), plasterR ? select(isPal, plasterR, float(0.9)) : float(0.9)))).mul(float(1).sub(wetK.mul(0.5)));
    rough = select(AX.marbleW.and(stoneB.not()), AX.rough.mul(float(1).sub(wetK.mul(0.5))), rough);       // honed marble: the sheen below reads it
    if (PH) rough = rough.add(phOnF.mul(float(0.5).sub(phH).mul(0.18).add(wAge.mul(0.04)))).min(1);      // the photo stone: rougher in its pits and with age, its worn crests a little smoother
    if (weather && weather.wall) { const w = weather.wall({ albedo: alb, roughness: rough, normal: N, position: P, ao: aoK, up: sillStreak }); alb = w.albedo ?? alb; rough = w.roughness ?? rough; N = w.normal ?? N; }      // <- the spot for wetSurface() / snowCover() of sdk/src/weather
    const glow = exp(P.y.max(0).div(5.5).negate()).mul(nightK).mul(lamps ? 0.12 : 0.42);        // shop light washing the first storeys
    const lampW = lamps ? lamps.at(P).mul(exp(P.y.max(0).div(9).negate())).mul(N.y.abs().oneMinus().mul(0.8).add(0.2)) : vec3(0);
    const Rw = reflect(V, N), sheen = reflEnv({ TSL, U, skyEnv }, Rw).mul(Fr0).mul(float(1).sub(rough).mul(0.9).add(0.05)).mul(aoK).mul(float(1).sub(glassSt));
    const wallC = lit(N, alb).add(alb.mul(vec3(1.0, 0.72, 0.45)).mul(glow)).add(alb.mul(lampW)).add(sheen.mul(0.5));

    // ---- the rooms behind the glass
    const rh = h12(vec2(ci.x.add(seed.mul(97)), ci.y.add(seed.mul(53)))), rh2 = h12(vec2(ci.x.mul(1.7).add(seed.mul(31)), ci.y.mul(2.3).add(11))), rh3 = h12(vec2(ci.x.add(5.1), ci.y.mul(0.7).add(seed.mul(7))));
    const litFrac = U.lit.mul(nightK).mul(select(ground, float(1.45), float(1))).add(0.03), isLit = step(rh, litFrac), tv = step(0.9, rh2), warm = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.86, 0.64), rh2.mul(1.1).min(1)), roomCol = mix(select(glassSt, vec3(0.78, 0.9, 1.0), warm), vec3(0.55, 0.75, 1.0), tv);
    const wy = clamp(ly.sub(sill).div(winH), 0, 1), flick = sin(time.mul(8).add(rh.mul(60))).mul(0.15).add(0.9), curtain = step(0.6, rh3).mul(float(1).sub(isLit.mul(nightK))), curtC = mix(vec3(0.5, 0.44, 0.34), vec3(0.4, 0.46, 0.52), step(0.5, rh2)).mul(0.5);
    let interior;
    if (rooms) {
      // interior mapping: a box behind the pane, the view ray hits the back wall, a side wall, the floor or the ceiling; lit by a ceiling lamp when the room is on, by daylight from the window when it is not
      const Tc = normalize(cross(vec3(0, 1, 0), Ng).add(vec3(0.0001, 0, 0))), sg = sign(dot(dFdx(P), Tc).mul(dFdx(u)).add(dot(dFdy(P), Tc).mul(dFdy(u)))), T = Tc.mul(select(sg.equal(0), float(1), sg));
      const dz = max(dot(V, Ng).negate(), 0.04), dxn = dot(V, T).div(dz), dyn = V.y.div(dz), D = float(3.4).add(rh3.mul(2.6)), safe = (x) => select(abs(x).lessThan(0.0001), float(0.0001), x), hw = bayW.mul(0.5).sub(0.05);
      const tx = select(dxn.greaterThan(0), hw.sub(lx), hw.negate().sub(lx)).div(safe(dxn)), ty = select(dyn.greaterThan(0), floorH.sub(ly), ly.negate()).div(safe(dyn)), tz = min(min(D, tx), ty);
      const hx = lx.add(dxn.mul(tz)), hy = ly.add(dyn.mul(tz)), back = step(D.sub(0.001), tz), side = step(tx, tz.add(0.001)).mul(float(1).sub(back)), flo = step(ty, tz.add(0.001)).mul(step(dyn, 0)).mul(float(1).sub(back)).mul(float(1).sub(side)), cei = float(1).sub(back).sub(side).sub(flo).max(0);
      const wallTone = mix(vec3(0.78, 0.74, 0.66), mix(vec3(0.62, 0.74, 0.78), vec3(0.86, 0.66, 0.6), step(0.5, rh2)), step(0.4, rh3)), floorTone = vec3(0.32, 0.22, 0.15).mul(float(0.7).add(rh2.mul(0.6))), ceilTone = vec3(0.82, 0.82, 0.8);
      const surf = back.mul(wallTone).add(side.mul(wallTone.mul(0.85))).add(flo.mul(floorTone)).add(cei.mul(ceilTone));
      const lampP = vec3(0, floorH.sub(0.25), D.mul(0.42)), dl = vec3(hx, hy, tz).sub(lampP), lampI = float(1.6).div(float(1).add(dot(dl, dl).mul(0.2))), dayI = float(1).sub(nightK).mul(0.16).mul(exp(tz.mul(-0.5))).add(0.012);
      const couch = back.mul(step(hy, 0.55)).mul(step(abs(hx.sub(rh2.sub(0.5).mul(bayW).mul(0.5))), 0.7)).mul(0.55), tvRect = back.mul(step(abs(hx.sub(0.2)), 0.42)).mul(step(abs(hy.sub(1.05)), 0.28)).mul(tv);
      const lampCol = select(glassSt, vec3(0.78, 0.9, 1.0), warm), onC = surf.mul(float(1).sub(couch)).mul(lampCol).mul(lampI).add(tvRect.mul(vec3(0.5, 0.7, 1.1)).mul(flick).mul(1.6)), offC = surf.mul(vec3(0.9, 0.95, 1.0)).mul(dayI).mul(float(1).sub(couch.mul(0.8)));
      const roomC = mix(offC, onC, isLit.mul(nightK).add(isLit.mul(float(1).sub(nightK)).mul(0.25))).mul(select(ground, float(1.05), float(1)));
      // curtains (the outer thirds of the pane, with folds) and blinds (slats over the top part), warm and glowing when the room is lit
      const cpos = abs(lx).div(winW.mul(0.5)), curt = curtain.mul(sstep(0.5, 0.62, cpos)).mul(float(0.7).add(vn2(vec2(lx.mul(26), 1.0)).mul(0.3))), drop = rh2.mul(0.8).add(0.1), blindM = step(0.84, rh).mul(step(sill.add(winH.mul(float(1).sub(drop))), ly)).mul(float(0.55).add(step(0.5, fract(ly.mul(34))).mul(0.45)));
      const fab = mix(curtC, vec3(0.82, 0.78, 0.7), 0.5).mul(float(0.55).add(dayI.mul(0.6))).add(roomCol.mul(0.5).mul(isLit.mul(nightK))), cover = max(curt, blindM);
      interior = mix(roomC, fab, cover.mul(0.85));
    } else {
      const inner = mix(float(0.5), float(1.15), wy).mul(float(0.75).add(sstep(0.35, 0.0, abs(lx.div(winW.mul(0.5)).sub(rh3.sub(0.5)))).mul(0.5))), emissive = roomCol.mul(inner).mul(select(ground, float(1.7), float(1.15))).mul(mix(float(1), flick, tv));
      const interiorOff = mix(vec3(0.018, 0.022, 0.03).mul(float(0.5).add(wy)), lit(vec3(0, 0, 1), curtC), curtain.mul(float(1).sub(nightK.mul(0.85)))).mul(float(1).sub(nightK.mul(0.8)));
      interior = mix(interiorOff, emissive, isLit);
    }
    const R = reflect(V, Ng), refl = reflEnv({ TSL, U, skyEnv }, R).mul(0.75), FrG = clamp(Fr0.add(select(glassSt, float(0.2), float(0.1))), 0, 0.85);
    const glassC = interior.mul(float(1).sub(FrG.mul(0.6))).mul(float(1).sub(oldF.mul(0.45))).add(refl.mul(FrG).mul(float(1).sub(isLit.mul(nightK).mul(0.55))));
    const frameC = lit(Ng, vec3(0.1, 0.1, 0.11));
    // ---- a shop sign above the ground floor windows (fascia): painted by day, lit at night
    const fasc = ground.select(sstep(floorH.mul(0.76), floorH.mul(0.8), ly).mul(sstep(floorH.mul(0.96), floorH.mul(0.92), ly)).mul(sstep(bayW.mul(0.47), bayW.mul(0.43), abs(lx))), float(0)).mul(step(0.35, h12(vec2(ci.x.add(seed.mul(41)), 9.3)))).mul(float(1).sub(glassSt)).mul(float(1).sub(oldF));
    const neonPick = h12(vec2(ci.x.add(seed.mul(13)), 4.4)), neon = mix(mix(vec3(1.0, 0.18, 0.5), vec3(0.15, 0.9, 1.0), step(0.33, neonPick)), vec3(1.0, 0.6, 0.15), step(0.66, neonPick));
    let wall = mix(wallC, frameC, frameM); wall = mix(wall, glassC, glassPane); wall = mix(wall, lit(Ng, neon.mul(0.5)).add(neon.mul(nightK).mul(2.2)), fasc);
    // far away a window is smaller than a pixel: fade to its average
    const farK = sstep(0.28, 0.9, px), avgGlass = mix(refl.mul(0.5).add(vec3(0.02)), roomCol.mul(0.9), litFrac.min(0.9).mul(0.55)), wallAvg = mix(wallC, avgGlass.mul(select(glassSt, float(1), float(0.75))), select(glassSt, float(0.5), float(0.27)).mul(float(1).sub(band.mul(0.5))).mul(float(1).sub(blankF)));
    wall = mix(wall, wallAvg, farK);
    // ---- roofs (flat: gravel; slopes: tiles), plain parapets and clutter, awnings
    const gravel = vec3(0.11, 0.11, 0.115).mul(float(0.8).add(vn2(P.xz.mul(1.9)).mul(0.4))).mul(float(0.9).add(vn2(P.xz.mul(23)).mul(0.2)).mul(sstep(0.2, 0.05, px).mul(0.5).add(0.5)));
    const tile = mix(L(0.5, 0.2, 0.14), L(0.24, 0.26, 0.31), step(0.5, sd2)).mul(float(0.85).add(vn2(vec2(P.x.add(P.z).mul(2.2), P.y.mul(3.3))).mul(0.3)));
    const paved = vec3(0.3, 0.3, 0.29).mul(float(0.82).add(vn2(P.xz.mul(0.9)).mul(0.25))), lawnC = mix(L(0.12, 0.3, 0.1), L(0.2, 0.4, 0.14), vn2(P.xz.mul(0.7)));
    // roof styles (the styles table of the grammar names them): 0 gravel, 1 hashed tile, 2 slate, 3 terracotta, 4 timber, 5 zinc, 6 straw, 7 green roof, 8 pavement, 9 lawn, 10 copper, 11 verdigris, 12 painted red, 13 painted blue.
    // A roof is drawn in its own coordinates: courses by height (they follow the eave on any slope), the position along a course by the direction of the eave (perpendicular to the face's horizontal normal)
    const nh = normalize(vec2(Ng.x, Ng.z).add(0.0001)), ru = P.x.mul(nh.y.negate()).add(P.z.mul(nh.x)), rv = P.y.mul(1.7), nearR = sstep(0.12, 0.03, px);
    const course = (cw, chh, off) => { const r = rv.div(chh), row = floor(r), c = floor(ru.div(cw).add(row.mul(off))); return { row, c, rf: fract(r), tone: h12(vec2(c.add(seedI.mul(3.1)), row)) }; };
    const slateT = course(0.34, 0.26, 0.5), terraT = course(0.21, 0.36, 0.0), plankT = course(0.22, 100.0, 0.0);
    // terracotta pantiles (roof style 3): channels down the slope, a tile 0.21 m across, courses lapping every 0.36 m up it, each tile its own firing, weathered from orange to a brown-grey in broad patches, pale lichen in spots and moss in the laps; far off the channels and laps fade to their mean
    const roll = sin(fract(ru.div(0.21)).mul(6.2832)).mul(0.5).add(0.5), lapR = sstep(0.22, 0.0, terraT.rf), fired = RS('roof:tiles', 0.6, 0.3, 0.2).mul(float(0.8).add(terraT.tone.mul(0.4)));
    const aged = mix(fired, L(0.44, 0.33, 0.27), sstep(0.25, 0.85, vn2(P.xz.mul(0.32).add(seedI)).mul(0.7).add(terraT.tone.mul(0.3)))), lichen = sstep(0.8, 0.88, vn2(P.xz.mul(6.5).add(seedI.mul(0.3)))).mul(0.3), moss = sstep(0.62, 0.8, vn2(P.xz.mul(1.1).add(4.1))).mul(lapR.mul(0.7).add(0.1)).mul(0.4);
    const slateC = L(0.2, 0.22, 0.27).mul(float(0.8).add(slateT.tone.mul(0.4))).mul(float(1).sub(sstep(0.16, 0.0, slateT.rf).mul(0.35).mul(nearR))), terraC = mix(mix(aged, L(0.64, 0.6, 0.48), lichen), L(0.24, 0.27, 0.13), moss).mul(float(1).sub(lapR.mul(0.42).mul(nearR))).mul(mix(float(0.94), float(0.78).add(roll.mul(0.32)), nearR));
    // timber boards (roof style 4; on a wall the planks stand upright: the machiya's board walls, vernacular.js): weathered grey-brown at a low tone, fresh warm wood at a high one
    const timberC = mix(L(0.27, 0.21, 0.16), L(0.4, 0.27, 0.16), sd2).mul(float(0.75).add(plankT.tone.mul(0.5))).mul(float(0.9).add(vn2(vec2(ru.mul(3), rv.mul(40))).mul(0.2))).mul(float(1).sub(step(0.93, fract(ru.mul(4.5))).mul(0.4).mul(nearR)));
    // a board wall at a low tone is charred dark cedar, worn back to silvered grain in streaks down the boards as it ages; timber flagged with bay code 255 (the koshi lattice, vernacular.js `faded`) is weathered unpainted wood, grey-brown, paler with age
    const vertT = sstep(0.4, 0.25, abs(Ng.y)), charK = sstep(0.42, 0.18, sd2).mul(vertT), fadedT = A.info.z.greaterThan(0.9), wornT = sstep(0.5, 0.85, vn2(vec2(ru.mul(5), rv.mul(0.35)).add(seedI))).mul(wAge.mul(0.55).add(0.12));
    const charC = mix(L(0.072, 0.064, 0.058), L(0.3, 0.27, 0.23), wornT).mul(float(0.85).add(plankT.tone.mul(0.3))), fadedC = mix(L(0.33, 0.27, 0.2), L(0.5, 0.46, 0.4), wAge.mul(0.6).add(vn2(vec2(ru.mul(2), rv.mul(0.6))).mul(0.25))).mul(float(0.85).add(plankT.tone.mul(0.3)));
    const timberW = select(fadedT, fadedC, mix(timberC, charC, charK));
    const zincC = L(0.5, 0.53, 0.57).mul(float(1).sub(step(0.94, fract(ru.mul(2))).mul(0.3).mul(nearR))).mul(float(0.95).add(vn2(P.xz.mul(0.4)).mul(0.1))), strawC = RS('roof:thatch', 0.52, 0.4, 0.2).mul(float(0.7).add(vn2(vec2(ru.mul(16), rv.mul(2.5))).mul(0.5))), greenC = mix(L(0.12, 0.25, 0.07), L(0.3, 0.38, 0.12), vn2(P.xz.mul(1.6))).mul(float(0.85).add(vn2(P.xz.mul(14)).mul(0.3)));
    // copper sheet on domes and spires: standing seams down the slope, aged brown (10) or gone to verdigris with brown runs where rain keeps it clean (11); a painted dome (12 red, 13 blue: the Cyclades) is lime paint, a little patchy, renewed at different times
    const seamK = float(1).sub(step(0.93, fract(ru.mul(1.6))).mul(0.35).mul(nearR)), copperC = mix(L(0.3, 0.2, 0.14), L(0.42, 0.29, 0.2), vn2(vec2(ru.mul(0.7), rv.mul(0.5)).add(seedI))).mul(seamK);
    const verdC = mix(mix(L(0.3, 0.52, 0.44), L(0.2, 0.38, 0.31), vn2(P.xz.mul(0.6).add(rv.mul(0.3)))), copperC, sstep(0.68, 0.9, vn2(vec2(ru.mul(2.5), rv.mul(0.25)))).mul(0.55)).mul(seamK);
    const limeK = float(0.88).add(vn2(vec2(ru.mul(1.3), rv.mul(1.3)).add(seedI)).mul(0.16)), paintR = L(0.6, 0.15, 0.11).mul(limeK), paintB = L(0.13, 0.32, 0.6).mul(limeK);
    let roofA = select(style.equal(13), paintB, select(style.equal(12), paintR, select(style.equal(11), verdC, select(style.equal(10), copperC, select(style.equal(9), lawnC, select(style.equal(8), paved, select(style.equal(7), greenC, select(style.equal(6), strawC, select(style.equal(5), zincC, select(style.equal(4), timberW, select(style.equal(3), terraC, select(style.equal(2), slateC, select(style.equal(1), tile, gravel)))))))))))));
    // an aged roof: cushions of moss where it is damp, pale lichen in spots, the whole a little darker and greener; not on a board wall, copper, paint, lawn or paving
    const ageRoof = (col) => { const rb = vn2(P.xz.mul(0.8).add(seedI.mul(0.7))), rf = vn2(P.xz.mul(4.6).add(rv.mul(0.6)).add(2.3)), rl = vn2(P.xz.mul(7.9).add(5.1));
      const mo = sstep(0.5, 0.76, rb.add(rf.mul(0.35)).sub(0.08)).mul(wD.mul(0.7).add(0.3)), li = mix(float(0.12), sstep(0.7, 0.77, rl), fineK).mul(float(0.4).add(licDry.mul(0.6)));
      const k = wAge.mul(select(style.greaterThan(9.5).or(style.equal(7)).or(style.equal(8)).or(charK.greaterThan(0.5)).or(fadedT), float(0), float(1)));
      return mix(mix(col.mul(float(1).sub(k.mul(0.15))).mul(mix(vec3(1), vec3(0.92, 1.0, 0.86), k.mul(wD))), mossC.mul(float(0.8).add(rf.mul(0.4))), mo.mul(k).mul(0.85)), L(0.62, 0.63, 0.56), li.mul(k).mul(0.7)); };
    roofA = ageRoof(roofA);
    if (weather && weather.roof) { const w = weather.roof({ albedo: roofA, roughness: float(0.85), normal: Ng, position: P, ao: aoK }); roofA = w.albedo ?? roofA; }     // <- roofs: wetness and snow cover
    // the pantiles' relief: the barrel of each tile across the slope and the lip at the foot of each course bend the normal, from the same profile the colour uses; flat far off
    const tilt = sin(fract(ru.div(0.21)).mul(6.2832).add(1.5708)).mul(0.62), lipN = sstep(0.2, 0.0, terraT.rf).mul(0.5);
    const Nroof = select(style.equal(3), normalize(Ng.sub(vec3(nh.y.negate(), 0, nh.x).mul(tilt.mul(nearR))).add(vec3(nh.x, 0, nh.y).mul(lipN.mul(nearR)))), Ng);
    // ---- one Library material (wall kind 7 parts; copper, slate and painted roofs): its own colour, roughness, metal and bump; on a roof the courses stay the roof's (each slate its own tone, the lap's shadow and lip, copper's standing seams); grime where parts meet (the AO: cornices, drums, eaves), and the sheen its roughness gives (arch-surface.js archLit) marble out of doors: the Library's marble, then what centuries do to it there: the white gone to a warm cream, iron streaks running down it in rust and honey (narrow, vertical: the rain carries them), grey crusts high up and under the cornice where the rain does not wash, the foot of the steps greyed by splash and soil; and honed by the weather, never polished (its sheen was the milk). A marble roof slope (a gable that wrote its slope in fuv, parts.js) is laid in Greek tiles: flat pans 0.66 m across with a ridged cover tile over each joint, courses of 0.9 m lapping up the slope, each tile its own tone; far off they fade to their mean
    const mOn = AX.marble.and(kind.equal(7)), mAcross = select(abs(Ng.x).greaterThan(abs(Ng.z)), P.z, P.x).add(seedI.mul(0.37));
    const mStreak = sstep(0.55, 0.85, vn2(vec2(mAcross.mul(2.6), P.y.mul(0.22))).mul(0.75).add(vn2(vec2(mAcross.mul(9), P.y.mul(0.6))).mul(0.25))).mul(wAge.mul(0.6).add(0.4));
    const mHoney = sstep(0.35, 0.7, vn2(vec2(mAcross.mul(0.45), P.y.mul(0.3)).add(7.7))).mul(0.5), mWarm = mix(vec3(1, 0.955, 0.87), vec3(0.97, 0.75, 0.5), mStreak.mul(0.6).add(mHoney.mul(0.35)));
    const mSoot = sstep(0.5, 0.8, vn2(vec2(mAcross.mul(0.7), P.y.mul(0.5)).add(13.1))).mul(sstep(2.5, 7.0, P.y)).mul(wAge.mul(0.5).add(0.2)).add(float(1).sub(aoK).mul(0.9)).min(1);
    const mFoot = exp(P.y.max(0).div(1.1).negate()).mul(float(0.75).add(vn2(vec2(mAcross.mul(3), P.y.mul(2))).mul(0.5))).min(1);
    const mDirt = mix(vec3(1), vec3(0.6, 0.6, 0.57), mSoot.mul(0.55)).mul(mix(vec3(1), mix(vec3(0.66, 0.64, 0.58), vec3(0.6, 0.64, 0.55), wD), mFoot.mul(0.7)));
    const sinT = TSL.sqrt(max(float(1).sub(Ng.y.mul(Ng.y)), 0.04)), mRoof = mOn.and(A.fuv.y.greaterThan(0.5)).and(Ng.y.greaterThan(0.08)).and(Ng.y.lessThan(0.9995));
    const mS = clamp(A.fuv.y.sub(1), 0, 1).mul(A.fuv.x.div(sinT).max(0.5)), mxT = ru.div(0.66), mfx = fract(mxT), dRid = min(mfx, float(1).sub(mfx)).mul(0.66), onRid = sstep(0.085, 0.055, dRid);
    const mRow = floor(mS.div(0.9)), mFy = fract(mS.div(0.9)), mLap = sstep(0.07, 0.0, mFy), mTile = h12(vec2(floor(mxT.add(0.5)).add(seedI.mul(3.1)), mRow));
    const mRoofK = float(0.9).add(mTile.mul(0.2)).mul(float(1).sub(mLap.mul(0.38).mul(nearR))).mul(mix(float(1), float(1.08), onRid.mul(nearR))).mul(float(1).sub(sstep(0.075, 0.09, dRid).mul(sstep(0.11, 0.09, dRid)).mul(0.3).mul(nearR)));
    const mTilt = select(mfx.lessThan(0.5), float(1), float(-1)).mul(onRid).mul(0.55).mul(nearR), mRoofN = normalize(Ng.add(vec3(nh.y.negate(), 0, nh.x).mul(mTilt)).add(vec3(nh.x, 0, nh.y).mul(mLap.mul(0.4).mul(nearR))));
    const marbleA = select(mRoof, ageRoof(AX.color.mul(mix(vec3(1, 0.955, 0.87), vec3(0.9, 0.82, 0.68), mHoney)).mul(mRoofK)), AX.color.mul(mWarm).mul(mDirt)).mul(0.9);
    const archK = select(AX.slate, float(0.8).add(slateT.tone.mul(0.4)).mul(float(1).sub(sstep(0.16, 0.0, slateT.rf).mul(0.35).mul(nearR))), select(AX.copper, seamK, float(1)));
    const archA = select(AX.paint, plasterA, select(AX.slate, ageRoof(AX.color), select(mOn, marbleA, AX.color))).mul(archK).mul(float(1).sub(float(1).sub(aoK).mul(0.45))).mul(float(1).sub(wetK.mul(0.3)));
    const archN = normalize(select(AX.slate.and(kind.equal(1)), AX.normal.add(vec3(nh.x, 0, nh.y).mul(sstep(0.14, 0.0, slateT.rf).mul(0.45).mul(nearR))), select(mRoof, mRoofN, AX.normal)));
    const archC = archLit({ TSL, U, lit, skyEnv, V, sh, aoK }, archN, archA, select(mOn, AX.rough.max(0.78), AX.rough), AX.metal);      // weathered marble is matte: no glints
    const roofC = select(AX.any, archC, lit(Nroof, roofA)), plainC = lit(Ng, select(isPal, plasterA.mul(float(1).sub(splash.mul(1.4))).mul(cornerDirt).mul(float(1).sub(wetK.mul(0.3))), base.mul(tint)).mul(0.78));   // a painted plain wall also takes the splash at its foot, the corner dirt and the wet
    // a balcony railing arrives as an awning-kind quad with fuv.y > 0.5 (fuv.y > 1.5 is its height in metres, else 1.05): vertical bars with a period of 2 fuv.x units (12 cm), mid grey on light grey, faded to their mean by the pixel footprint, and a solid 6 cm top rail
    const railQ = A.fuv.y.greaterThan(0.5), railH = select(A.fuv.y.greaterThan(1.5), A.fuv.y, float(1.05)), lyR = P.y.sub(floor(P.y.div(floorH).add(0.02)).mul(floorH)), barK = sstep(0.1, 0.03, px), barM = mix(float(0.635), mix(float(0.82), float(0.45), step(0.5, fract(A.fuv.x.mul(0.5)))), barK), topR = step(railH.sub(0.06), lyR);
    const railC = lit(Ng, vec3(mix(barM, float(0.4), topR)));
    // shutter green: each house its own between a dull bottle green and sage, faded toward grey-green with its age, one in eight brown (was one toy green)
    const gh = h12(vec2(seedI, 29.7)), gh2 = h12(vec2(seedI, 31.3)), greenV = mix(mix(mix(L(0.2, 0.33, 0.25), L(0.4, 0.55, 0.45), gh), L(0.5, 0.51, 0.45), wAge.mul(0.7).mul(gh2).add(0.08)), L(0.3, 0.18, 0.12), step(gh2, 0.12));
    const sp = A.fuv.x.mul(0.5), stripe = step(0.5, fract(sp)), awnBase = select(isPal, palC, pick(style, [L(0.8, 0.15, 0.15), L(0.15, 0.4, 0.75), greenV, L(0.9, 0.7, 0.2), L(0.5, 0.2, 0.55), L(0.9, 0.9, 0.85), L(0.9, 0.4, 0.1), L(0.2, 0.2, 0.22)])), awnC = lit(Ng, mix(awnBase, vec3(0.85, 0.85, 0.82), stripe).mul(0.8));
    const col = select(kind.equal(7), archC, select(kind.lessThan(0.5).or(oldB), wall, select(kind.lessThan(1.5), roofC, select(kind.lessThan(2.5), plainC, select(railQ, railC, awnC)))));
    // ---- snow: on roofs by their pitch, on every top (sills, ledges, copes, cornices, chimney caps), a rim on a rough wall's stone ledges and on the painted sills, melted round the chimneys; inside one If on the page's snow amount, so a snowless page pays nothing
    const wallSel = select(kind.lessThan(0.5).or(oldB), float(1), float(0)), sillTop = wallSel.mul(float(1).sub(blankF)).mul(select(glassSt, float(0), float(1))).mul(step(abs(lx), winW.mul(0.5).add(0.05))).mul(sstep(0.055, 0.035, sill.sub(ly))).mul(step(0.0, sill.sub(ly)));
    const snowC = snowOver({ THREE, TSL, col, Ng, N: select(wallSel.greaterThan(0.5), N, Ng), P, ru, rv, roof: select(kind.equal(1), float(1), float(0)), sill: sillTop, lit, vn2, aoK });
    return vec4(fog(snowC, P), 1);
  })();
  return facade;
}
