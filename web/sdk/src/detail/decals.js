// DECALS: what time, weather and neglect leave on stone, placed where it physically collects, never as blotches across it: crust pale grey crustose sheets over most of an old wall's faces: P.crustShare from the photo lichen crusty discs on the faces only (the tile's spots), in colonies, three kinds: pale grey, yellow-orange on the sunny tops (Xanthoria), black dots; more with age and exposure moss cushions in the gaps and on the top edges of stones (the tile's ledges), thick at the foot and on the top course, with neglect and damp soot the black crust gritstone grows where rain does not wash it: large soft patches, under ledges more than on them, with age stains water streaks running down the face from the top (the coping drips), with wet and age foot contact detail: damp darkening and splashed soil at the foot of the wall, higher when wet All attribute-driven, all from the tile's mip-safe channels and low-frequency noise in the wall's own metres, so they hold still at any distance. decalsOf(TSL, ctx) -> { color, rough, moss } on top of the stone's own colour.

/** value noise in TSL (the masonry shader's), -: 0..1 */
export function noiseOf(TSL) {
  const { float, vec2, floor, fract, sin, dot, mix } = TSL;
  const h12 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
  const vn2 = (p) => { const i = floor(p), f = fract(p), w = f.mul(f).mul(f.mul(-2).add(3)); return mix(mix(h12(i), h12(i.add(vec2(1, 0))), w.x), mix(h12(i.add(vec2(0, 1))), h12(i.add(vec2(1, 1))), w.x), w.y); };
  const fbm = (p) => vn2(p).mul(0.55).add(vn2(p.mul(2.13).add(7.1)).mul(0.3)).add(vn2(p.mul(4.7).add(3.3)).mul(0.15));
  return { h12, vn2, fbm, float };
}

/**
 * ctx: { color (vec3, the stone's albedo), mask (1 stone), cav (1 open), ledge, spots, uvM (metres on the wall), above (metres above the wall's foot), top (metres: the wall's top),
 *        U: { age, wet, care, exposure, seed } uniforms, P (optional palette: crust, crustShare 0..1, lichen, lichenSun, lichenDark, lichenShare, moss, mossLit, soil; linear rgb) }
 */
export function decalsOf(TSL, ctx) {
  const { float, vec2, vec3, mix, smoothstep, clamp, max, min } = TSL, { fbm, vn2 } = noiseOf(TSL);
  const { color, mask, cav, ledge, spots, uvM, above, top, U } = ctx, P = ctx.P ?? {};
  const c3 = (a) => vec3(a[0], a[1], a[2]);
  const lichenC = c3(P.lichen ?? [0.5, 0.51, 0.45]), lichenSun = c3(P.lichenSun ?? [0.6, 0.45, 0.16]), mossC = c3(P.moss ?? [0.07, 0.11, 0.025]), mossLit = c3(P.mossLit ?? [0.2, 0.27, 0.05]), soilC = c3(P.soil ?? [0.13, 0.1, 0.07]);
  const crustC = c3(P.crust ?? [0.5, 0.5, 0.46]), darkC = c3(P.lichenDark ?? [0.05, 0.047, 0.04]), crustAmt = float(P.crustShare ?? 0.5), lichenAmt = float(P.lichenShare ?? 1);
  const q = uvM.add(U.seed), neglect = float(1).sub(U.care), aged = smoothstep(0.05, 0.6, U.age);
  // the crust: the pale grey crustose lichen that covers most of an old limestone wall's faces in soft-edged sheets a hand to a forearm across; Shares and colours from the palette (fitted to the photo: P.crust, P.crustShare)
  const sheet = fbm(q.mul(4.2).add(vec2(17.3, 2.9))).add(vn2(q.mul(19)).mul(0.18)), crust = smoothstep(float(0.72).sub(crustAmt.mul(0.42)), float(0.8).sub(crustAmt.mul(0.42)), sheet).mul(mask).mul(aged).mul(mix(float(0.6), float(1.1), U.exposure)).toVar();
  let col = mix(color, crustC.mul(mix(float(0.88), float(1.08), vn2(q.mul(31)))), clamp(crust.mul(0.78), 0, 0.85));
  // lichen: colonies a metre or so across, the discs inside them, of three kinds by a noise a hand across: pale grey crust, yellow-orange (Xanthoria, on the sunny tops) and the black dots
  const colony = smoothstep(0.3, 0.62, fbm(q.mul(0.9).add(vec2(3.1, 7.7)))), lich = spots.mul(colony).mul(aged).mul(mix(float(0.55), float(1.15), U.exposure)).mul(lichenAmt).mul(mask).toVar();
  const sunny = clamp(ledge.mul(1.6).mul(U.exposure).add(smoothstep(0.55, 0.8, vn2(q.mul(2.3).add(11)))).mul(0.6), 0, 1), kindN = vn2(q.mul(8.5).add(41.3));
  const yellow = clamp(sunny.add(smoothstep(0.62, 0.78, kindN)), 0, 1), dark = smoothstep(0.3, 0.18, kindN).mul(float(1).sub(sunny));
  const lichCol = mix(mix(lichenC, lichenSun, yellow), darkC, dark).mul(mix(float(0.8), float(1.05), U.exposure));
  col = mix(col, lichCol, clamp(lich.mul(0.85), 0, 0.85));
  // rosettes: the crusty foliose and crustose rosettes of an old wall, thick on the copes and the wall top and on the weather side, sparse in the damp foot and under moss (on for stone, which hands in its world normal Nw; another material opts in with P.rosetteShare, so the wood family that borrows decalsOf keeps its own look)
  const rOn = 'Nw' in ctx || P.rosetteShare != null, R = rOn ? rosettesOf(TSL, { uvM, U, P, mask, above, top, Nw: ctx.Nw ?? null, wet: U.wet }) : { cov: float(0) };
  if (rOn) col = mix(col.mul(float(1).sub(R.ring.mul(0.2))), R.color, R.cov);
  // soot: the black crust in big soft patches, more where sheltered (not on the ledges), with age
  const soot = smoothstep(0.45, 0.85, fbm(q.mul(vec2(0.55, 0.9)).add(21.7))).mul(U.age).mul(float(1).sub(ledge.mul(0.6))).mul(float(1.1).sub(U.exposure.mul(0.5)));
  col = col.mul(float(1).sub(soot.mul(0.55)));
  // stains: streaks running down from the top, the drip lines of the coping
  const fromTop = smoothstep(top.sub(1.1), top.sub(0.05), above), streak = smoothstep(0.5, 0.82, vn2(vec2(q.x.mul(9), q.y.mul(0.45)))).mul(fromTop).mul(U.wet.mul(0.6).add(U.age.mul(0.5)));
  col = mix(col, col.mul(vec3(0.62, 0.66, 0.58)), clamp(streak, 0, 0.8));
  // moss: in the gaps and on the top edges, low on the wall and in the top course, with neglect and damp; patchy, never a band
  const foot = float(1).sub(smoothstep(0.0, U.wet.mul(0.35).add(0.35), above)), topBand = smoothstep(top.sub(0.35), top.sub(0.02), above);
  const where = clamp(float(1).sub(mask).mul(float(1).sub(cav).mul(0.6).add(0.55)).add(ledge.mul(0.85)), 0, 1);
  // the lower joints: moss cushions fill the gaps of the bottom courses, thinning up the wall to the odd joint at chest height
  const lowJoints = float(1).sub(smoothstep(0.15, U.wet.mul(0.3).add(0.7), above)).mul(0.75).add(0.25).mul(float(1).sub(mask));
  const mossAmt = clamp(neglect.mul(0.75).add(U.wet.mul(0.45)), 0, 1).mul(foot.mul(0.95).add(topBand.mul(0.6)).add(0.2).add(lowJoints.mul(1.3)));
  const moss = clamp(where.mul(mossAmt).mul(smoothstep(0.26, 0.56, fbm(q.mul(1.7).add(5.3)))).mul(1.6), 0, 1).toVar();
  col = mix(col, mix(mossC, mossLit, vn2(q.mul(9)).mul(ledge.add(0.4)).add(vn2(q.mul(37)).mul(0.35)).min(1)), moss.mul(0.92));
  // the foot: damp darkening and splashed soil, higher when wet
  const damp = float(1).sub(smoothstep(0.0, U.wet.mul(0.5).add(0.18), above)), splash = damp.mul(damp).mul(smoothstep(0.35, 0.7, vn2(q.mul(vec2(14, 22))))).mul(0.65);
  col = mix(col.mul(float(1).sub(damp.mul(0.35).mul(U.wet.add(0.4)))), soilC, splash);
  const rough = clamp(float(0.92).sub(damp.mul(U.wet).mul(0.35)).add(moss.mul(0.08)).add(R.cov.mul(0.05)), 0.45, 1);
  return { color: col, rough, moss, lichen: lich, soot, crust, rosettes: R.cov };
}

/*
 * LICHEN ROSETTES. Two kinds, by a hash per rosette:
 * grey-green  crustose and foliose rosettes (Lecanora, Parmelia): a paler lobed growing rim round an older, darker, cracked centre
 * yellow      Xanthoria and Candelariella: yellow lobes, an orange centre dotted with darker fruiting discs; where birds perch and the sun lands (the copes, the wall top, up faces)
 * Each rosette is a disc 1 to 5 cm across with a lobed edge (two sines on the angle) and a faint dark ring outside it (the raised thallus' shadow), in two jittered grids (big and small), one cell
 * looked up per grid, so it is a handful of hashes. Placement is attribute-driven: age, exposure (more), wet (a damp foot has moss, not lichen), care (none: lichen does not mind), the face's
 * world normal (up faces 2.1 times, the weather side 1 to 1.7 times) and the band at the top of the wall (the copes). Fades with distance: once a rosette is under a few pixels it becomes its
 * expected coverage in the mixed colour, so the copes stay pale at the far end of a lane and nothing shimmers.
 * the near lit faces 0.09, so the copes carry about three times the faces' rosettes (place: top band 1.6, up 1.1); the pale lichen's luma 174 of 255 (linear 0.43) sets the grey-green.
 * ctx: { uvM (metres), U { age, wet, exposure, seed, weather (vec3 world, toward the rain-bearing wind) }, P (palette: rosette, rosetteRim, rosetteYellow, rosetteCore, rosetteShare, rosetteYellowShare,
 * rosetteSize), mask (1 stone), above, top (m), Nw (the face's world normal, or null), wet } -> { color, cov (0..1) }
 */
export function rosettesOf(TSL, ctx) {
  const { float, vec2, vec3, mix, smoothstep, clamp, floor, fract, length, sin, max, dot, normalize, fwidth, step } = TSL, { h12, vn2 } = noiseOf(TSL);
  const { uvM, U, mask, above, top } = ctx, P = ctx.P ?? {}, c3 = (a) => vec3(a[0], a[1], a[2]);
  const greyC = c3(P.rosette ?? [0.42, 0.43, 0.37]), rimC = c3(P.rosetteRim ?? [0.53, 0.54, 0.48]), yelC = c3(P.rosetteYellow ?? [0.5, 0.42, 0.12]), coreC = c3(P.rosetteCore ?? [0.42, 0.28, 0.07]);
  const share = float(P.rosetteShare ?? 1), yShare = float(P.rosetteYellowShare ?? 0.2), size = float(P.rosetteSize ?? 1);
  const q = uvM.add(U.seed.mul(1.37)), aged = smoothstep(0.08, 0.7, U.age);
  // where: the face's world normal (up: copes' tops and wall tops; the weather side: faces turned toward U.weather), the top band (copes sit above `top`), never in the damp foot
  const Nw = ctx.Nw, up = Nw ? smoothstep(0.35, 0.9, Nw.y) : float(0), wx = Nw ? dot(normalize(Nw.xz.add(vec2(1e-4, 0))), normalize(U.weather.xz.add(vec2(1e-4, 0)))) : float(0.3);
  const weatherSide = smoothstep(-0.3, 0.75, wx).mul(float(1).sub(up)), topB = smoothstep(top.sub(0.4), top.add(0.02), above);
  const footDry = smoothstep(0.08, ctx.wet.mul(0.45).add(0.25), above);
  const place = float(0.32).add(weatherSide.mul(0.7)).add(up.mul(1.1)).add(topB.mul(1.6));
  const dens = clamp(share.mul(aged).mul(mix(float(0.45), float(1.15), U.exposure)).mul(place).mul(footDry).mul(0.42), 0, 0.92).toVar();
  const yel = clamp(yShare.mul(float(0.55).add(up.mul(0.9)).add(topB.mul(0.8))), 0, 0.9);
  const px = length(fwidth(uvM)).toVar();
  // one grid: cell (m), radius range (m); -> coverage, kind, the rim and the core of the rosette under the pixel
  const grid = (cell, r0, r1, off) => {
    const p = q.div(cell).add(off), id = floor(p), f = fract(p), a = h12(id), b = h12(id.add(vec2(17.1, 3.7))), c = h12(id.add(vec2(5.3, 29.9))), e = h12(id.add(vec2(41.7, 11.3)));
    const rm = mix(r0, r1, b.mul(b)).mul(size), r = rm.div(cell).min(0.46), ctr = vec2(0.5).add(vec2(c, e).sub(0.5).mul(float(1).sub(r.mul(2.1)).max(0)));
    const d = f.sub(ctr), ang = TSL.atan(d.y, d.x), lob = sin(ang.mul(floor(b.mul(5).add(5))).add(a.mul(6.28))).mul(0.1).add(sin(ang.mul(17).add(c.mul(9))).mul(0.045)).add(1);
    const rr = length(d).div(r.mul(lob)).toVar(), aa = max(fwidth(rr), 0.02);
    const on = smoothstep(a.add(0.03), a.sub(0.03), dens), disc = smoothstep(float(1).add(aa), float(1).sub(aa), rr).mul(on);
    const ring = smoothstep(1.0, 1.1, rr).mul(smoothstep(1.3, 1.1, rr)).mul(on);
    // resolved when the rosette spans more than a few pixels; else its expected coverage (the share of the cell a rosette covers, times the density)
    const k = smoothstep(rm.mul(0.9), rm.mul(0.22), px), expect = dens.mul(Math.PI * ((r0 + r1) * 0.5) ** 2 / (cell * cell));
    return { cov: mix(expect, disc, k), ring: ring.mul(k), rim: smoothstep(0.55, 0.93, rr).mul(disc), core: smoothstep(0.5, 0.12, rr).mul(disc), isY: step(c, yel), k };
  };
  const A = grid(0.11, 0.016, 0.048, vec2(0, 0)), B = grid(0.047, 0.006, 0.019, vec2(0.37, 0.71));
  const big = step(B.cov, A.cov), isY = mix(B.isY, A.isY, big), rim = mix(B.rim, A.rim, big), core = mix(B.core, A.core, big), k = max(A.k, B.k);
  // the areolae: an old crust cracks into islands a few mm across (the centre of a grey rosette); a yellow one's centre is dotted with fruiting discs
  const areo = smoothstep(0.62, 0.8, vn2(q.mul(320))).mul(core).mul(k), dots = smoothstep(0.7, 0.86, vn2(q.mul(240).add(7.7))).mul(core).mul(k);
  const grey = mix(greyC, rimC, rim.mul(0.85)).mul(float(1).sub(areo.mul(0.35))), yellow = mix(yelC, coreC, core.mul(0.55).add(dots.mul(0.4)));
  // unresolved: the mixed colour at the expected yellow share
  const colR = mix(grey, yellow, isY), colU = mix(mix(greyC, rimC, 0.35), mix(yelC, coreC, 0.2), yel), color = mix(colU, colR, k);
  const cov = clamp(max(A.cov, B.cov).mul(mask), 0, 0.97), ring = max(A.ring, B.ring).mul(mask).mul(float(1).sub(cov));
  return { color, cov, ring };
}
