// The petal material: ONE shader for every flower head (petals, sepals, discs, florets, stamens, pods, stems). The species is rows of the petal table (petals.js) and vertex attributes, never a new shader. What makes it read as a petal and not a card: thin-sheet light every light shining through from behind, lit by its colour and shadow (transmission, saturated and darkened along the veins), strongest when you look toward the sun; a soft velvet sheen at grazing angles colour base (throat) to body to tip, a basal blotch, a picotee edge, fine branching veins, speckles in the throat, a paler or tinted back, a little variation per petal relief veins as grooves and crinkle as a bump (screen-space derivatives of a height), so the crumpled poppy and the ribbed tulip catch the light cut-out the outline (and toothed or notched tips) cut by an SDF with derivative anti-aliasing and alpha to coverage No branches: every part is evaluated with arithmetic masks (CLAUDE.md shader rules), reused values are.toVar().
import { PETALS, PT_W, PT_H, petalTableData } from './petals.js';
import { translucentNodes, declareLight } from '../../materials/blocks/translucent.js';
import { skinNodes } from '../../materials/blocks/skin.js';
/* skin.js skinFront for every petal, measured on the stage's flowers */
export const SKIN_FRONT_PETAL = 0.2;

export function createPetalMaterial(env, mats) {
  const { THREE, TSL } = env;
  const { float, vec2, vec3, vec4, mix, sin, cos, pow, normalize, dot, length, max, min, abs, clamp, floor, fract, step, atan: atan2, log, texture, faceDirection, positionWorld, cameraPosition, mx_noise_float, transformNormalToView, fwidth, dFdx, dFdy, cross } = TSL;
  const { V, U, lvl, ign, hash1, vertexProgram } = mats, PI = Math.PI;
  const ss = (a, b, xv) => { const A = float(a), B = float(b), k = clamp(float(xv).sub(A).div(B.sub(A)), 0, 1); return k.mul(k).mul(float(3).sub(k.mul(2))); };   // edges may be numbers or nodes; never equal
  const tex = new THREE.DataTexture(petalTableData(), PT_W, PT_H, THREE.RGBAFormat, THREE.FloatType); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  let nRows = PETALS.length;
  const refresh = () => { if (PETALS.length !== nRows) { tex.image.data.set(petalTableData()); tex.needsUpdate = true; nRows = PETALS.length; } };
  const row = (pid, j) => lvl(texture(tex, vec2((j + 0.5) / PT_W, pid.add(0.5).div(PT_H))));

  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
  // the edge is anti-aliased analytically (fwidth) and resolved by alpha to coverage; a high alpha test would cut that ramp into stairs
  m.name = 'botany-petal'; m.positionNode = vertexProgram('petal'); m.alphaToCoverage = true; m.alphaTest = 0.04; m.transparent = false;

  // the code is an integer carried by a varying: perspective interpolation turns 384 into 383.9999, so round before floor (a stem pixel once read as a floret and was cut out)
  const pA = V.pA.r, pB = V.pB.r, x = pA.x, v = pA.y, code = floor(pA.z.add(0.5)), pid = code.sub(floor(code.div(128)).mul(128)).toVar('pid'), part = floor(code.div(128)).toVar('part');
  const P0 = row(pid, 0).toVar('P0'), P1 = row(pid, 1).toVar('P1'), P2 = row(pid, 2).toVar('P2'), P3 = row(pid, 3).toVar('P3'), P4 = row(pid, 4).toVar('P4'), P5 = row(pid, 5).toVar('P5');
  const P6 = row(pid, 6).toVar('P6'), P7 = row(pid, 7).toVar('P7'), P8 = row(pid, 8).toVar('P8'), P9 = row(pid, 9).toVar('P9'), P10 = row(pid, 10).toVar('P10'), P11 = row(pid, 11).toVar('P11');
  const isSheet = float(part.lessThan(0.5)), isDisc = float(part.greaterThan(0.5)).mul(float(part.lessThan(1.5))), isFl = float(part.greaterThan(1.5)).mul(float(part.lessThan(2.5))), isSolid = float(part.greaterThan(2.5));
  const isCut = isSheet.add(isFl).toVar('isCut');
  const hsh = pA.w, col0 = V.col.r, ao = pB.x, back = float(faceDirection.lessThan(0)).toVar('back');

  // ---- a sheet's outline: w(v) = W sin(pi v^a)^b (a puts the widest point at `peak`), a notched or toothed tip
  const t = clamp(v, 0.0005, 1).toVar('pt'), pk = P0.y, aa = log(0.5).div(log(max(pk, 0.05))), sn = sin(pow(t, aa).mul(PI)), bb = mix(P0.z, P0.w, ss(pk.sub(0.08), pk.add(0.08), t));
  // leaves too: pinnate lobes and marginal teeth (P11 = serration, vein slant, lobes, lobe depth)
  const lob = float(1).sub(P11.w.mul(float(0.5).sub(cos(t.mul(P11.z).mul(2 * PI)).mul(0.5))).mul(ss(0.1, 0.3, t)).mul(float(1).sub(ss(0.85, 1, t))).mul(step(0.5, P11.z)));
  const serr = float(1).add(P11.x.mul(abs(fract(t.mul(14)).sub(0.5)).mul(2).sub(0.5)));
  const hw = P0.x.mul(pow(max(sn, 0), bb)).mul(lob).mul(serr).toVar('hw'), xsS = x.div(max(hw, 0.002)).toVar('xsS');
  const teeth = P1.y, tw = float(0.5).add(cos(xsS.mul(PI).mul(teeth)).mul(0.5)), vcut = float(1).sub(P1.x.mul(float(1).sub(ss(0, 0.5, abs(xsS))))).sub(P1.z.mul(float(1).sub(tw)).mul(step(0.5, teeth)));
  const dSheet = min(hw.sub(abs(x)), vcut.sub(v));
  // ---- a floret: n petals round an eye on a card (u, v in -1..1)
  const r = length(vec2(x, v)).toVar('fr'), th = atan2(x, v), nP = max(P6.w, 3), cth = abs(cos(th.mul(nP).mul(0.5))), sth = sin(th.mul(nP).mul(0.5)), rIn = P6.z;
  const R = mix(rIn, float(1), pow(cth, mix(float(2.2), float(0.5), rIn))).mul(float(1).sub(P1.x.mul(ss(0.96, 1, cth)))).mul(0.97).toVar('fR');
  const dFl = R.sub(r);
  // ---- shared coordinates: xs across a petal (-1..1), vv from base (0) to tip (1)
  const xs = mix(xsS, sth, isFl).toVar('xs'), vv = mix(t, clamp(r.div(max(R, 0.05)), 0, 1), isFl).toVar('vv');
  const d = mix(dSheet, dFl, isFl).toVar('pd'), alpha = mix(float(1), clamp(d.div(max(fwidth(d), 1e-6)).add(0.5), 0, 1), isCut);
  // ---- veins: fine lines that fan from the base along the outline, a second finer set in the outer half, wiggled
  // veins fan from the base along the outline (petals, monocot leaves); with a slant (P11.y) they leave a midrib as a pinnate leaf's do
  const vn = max(P6.x, 1), wig = mx_noise_float(vec3(x.mul(9), v.mul(9), hsh.mul(17))).mul(0.06), pin = step(0.01, P11.y).mul(isSheet), q1 = mix(xs.mul(vn).mul(0.5), v.mul(vn).sub(abs(xs).mul(P11.y).mul(vn).mul(0.5)), pin).add(wig), q2 = q1.mul(2.0).add(0.25);
  const lw = max(fwidth(q1).mul(1.2), 0.035), l1 = float(1).sub(ss(0, lw, abs(fract(q1.add(0.5)).sub(0.5)))), l2 = float(1).sub(ss(0, lw, abs(fract(q2.add(0.5)).sub(0.5)))).mul(ss(0.35, 0.8, vv)).mul(0.55).mul(float(1).sub(pin.mul(0.75)));
  const q3 = q1.mul(3.1).add(mx_noise_float(vec3(xs.mul(13), v.mul(9), hsh.mul(41))).mul(0.4)), l3 = float(1).sub(ss(0, lw.mul(0.9), abs(fract(q3.add(0.5)).sub(0.5)))).mul(ss(0.12, 0.55, vv)).mul(0.32).mul(float(1).sub(pin)).mul(isSheet);
  const mid = float(1).sub(ss(0, lw.mul(0.3).add(0.02), abs(xs))).mul(pin), line = max(max(max(l1, l2), mid), l3).mul(ss(0.0, 0.1, vv)).mul(float(1).sub(ss(0.82, 1.0, vv).mul(0.6))).mul(isCut).toVar('vline');
  // ---- crinkle and the epidermis: a bump and a little brightness noise
  // detail fades out where it would be smaller than a pixel (the footprint of a unit of x in pixels), so nothing aliases into blocks at a distance
  const fw = max(fwidth(x), fwidth(v)).toVar('pfw'), lod1 = float(1).sub(ss(0.03, 0.12, fw.mul(7))), lod2 = float(1).sub(ss(0.03, 0.12, fw.mul(20))), lod3 = float(1).sub(ss(0.03, 0.12, fw.mul(90)));
  // crinkle runs along the petal (the creases of the bud fold radiate from the base): noise stretched along v
  const crk = mx_noise_float(vec3(xs.mul(2.6), v.mul(2.0), hsh.mul(31))).mul(0.75).mul(lod1).add(mx_noise_float(vec3(xs.mul(6.5), v.mul(5.5), hsh.mul(13))).mul(0.3).mul(lod2)).toVar('crk'), cells = mx_noise_float(vec3(x.mul(90), v.mul(90), hsh.mul(5))).mul(0.5).mul(lod3).add(0.5);
  const h = P6.y.mul(crk).sub(P5.w.mul(line).mul(0.03).mul(lod2)).mul(isCut).mul(U.petalBump).toVar('ph');

  // ---- the colour model of sheets and florets
  const c0 = col0;
  const c1 = mix(c0, P2.xyz, ss(0.3, 1.0, vv).mul(P2.w));                                                                           // toward the tip colour
  const blD = vv.add(abs(xs).mul(0.3).mul(vv)), bl = float(1).sub(ss(P4.w.mul(0.82), P4.w.mul(1.04).add(0.01), blD)).mul(step(0.001, P4.w));
  const c2 = mix(c1, P4.xyz, bl);                                                                                                    // a basal blotch (the poppy's black, the forget-me-not's white ring)
  const c3 = mix(P3.xyz, c2, min(ss(P3.w.mul(0.45), max(P3.w, 0.001), vv).add(step(P3.w, 0.001)), 1));                              // the throat (base) colour
  const sq = vec2(x, v).mul(P1.w.mul(70)), sc = floor(sq), sf = fract(sq).sub(0.5).add(vec2(hash1(sc.x.add(sc.y.mul(17.3))), hash1(sc.y.add(sc.x.mul(7.1)))).sub(0.5).mul(0.5));
  const spot = float(1).sub(ss(0.16, 0.26, length(sf))).mul(step(float(1).sub(P7.w), hash1(sc.x.mul(3.1).add(sc.y.mul(11.7))))).mul(ss(0.75, 0.15, vv)).mul(isCut);
  const halo = float(1).sub(ss(0.22, 0.42, length(sf))).mul(step(float(1).sub(P7.w), hash1(sc.x.mul(3.1).add(sc.y.mul(11.7))))).mul(ss(0.75, 0.15, vv)).mul(isCut);
  const c4 = mix(c3, mix(c3, vec3(1), 0.55), halo.mul(0.6)), c5 = mix(c4, P7.xyz, spot);                                         // speckles with a pale halo (foxglove, orchid lip)
  const edgeD = mix(hw.sub(abs(x)), R.sub(r), isFl), ed = float(1).sub(ss(P8.w.mul(0.4), max(P8.w, 0.001), edgeD)).mul(step(0.001, P8.w));
  const c6 = mix(c5, P8.xyz, ed);                                                                                                    // a picotee edge
  const c7 = mix(c6, P5.xyz, line.mul(P5.w));                                                                                        // veins
  const c8 = mix(c7, P10.xyz.mul(c7.add(0.25)), back.mul(P10.w).mul(isCut));                                                         // the back of the petal
  // a petal is deeper at its base and paler toward the tip; the crease down the middle reads as a faint darker line
  const petRow = isSheet.mul(float(1).sub(P9.w)).toVar('petRow'), crL = float(1).sub(ss(0, 0.07, abs(xs))).mul(ss(0.05, 0.3, vv)).mul(float(1).sub(ss(0.8, 1, vv))).mul(petRow);
  const streak = mx_noise_float(vec3(xs.mul(6.5), v.mul(1.3), hsh.mul(23))).mul(0.1).mul(lod1).mul(petRow), rimD = ss(0.86, 1.0, abs(xsS)).mul(ss(0.1, 0.4, vv)).mul(petRow).mul(0.16);
  const c8g = c8.mul(mix(float(1), mix(float(0.8), float(1.06), ss(0, 0.85, vv)), petRow)).mul(float(1).sub(crL.mul(0.14))).mul(float(1).add(streak)).mul(float(1).sub(rimD));
  const c = c8g.mul(float(0.92).add(hsh.mul(0.16))).mul(float(0.95).add(cells.mul(0.1)).mul(isCut).add(float(1).sub(isCut))).toVar('pc');       // per petal, and the cells

  // ---- the disc of a daisy or sunflower: florets on equal-area rings turned by the golden angle (the spiral rows), open florets round the rim, seeds inside, green buds in the middle
  const M = max(P6.x, 3), rr = clamp(r, 0, 1), qd = rr.mul(rr).mul(M), j = floor(qd), nj = floor(float(4 * PI).mul(j.add(0.5)).add(0.5)), ad = fract(th.div(2 * PI).add(j.mul(0.381966))).mul(nj), kid = j.mul(37).add(floor(ad));
  const du = fract(ad).sub(0.5).mul(float(2 * PI).mul(max(rr, 0.04)).div(max(nj, 1))), dv = fract(qd).sub(0.5).div(max(rr.mul(2).mul(M), 0.1)), flo = ss(float(0.5).div(M), float(0.18).div(M), length(vec2(du, dv)));
  const dc0 = mix(P4.xyz, P2.xyz, ss(float(1).sub(P2.w).sub(0.06), float(1).sub(P2.w).add(0.06), rr));
  const dc1 = mix(P3.xyz, dc0, ss(P3.w.mul(0.6), P3.w.mul(1.4).add(0.001), rr));
  const dc = dc1.mul(mix(float(0.45), float(0.85).add(hash1(kid).mul(0.35)), flo)).mul(col0.mul(0.6).add(0.4).div(0.85));
  // ---- solids: the vertex colour with fine stripes (ribs on a pod, a stem) and noise
  const so = col0.mul(float(1).sub(P5.w.mul(0.35).mul(cos(x.mul(PI).mul(P6.x)).mul(0.5).add(0.5)).mul(lod2))).mul(float(0.94).add(mx_noise_float(vec3(x.mul(1.3), v.mul(6), hsh.mul(9))).mul(0.06)));

  const C0 = c.mul(isCut).add(dc.mul(isDisc)).add(so.mul(isSolid));
  const bud = pB.z, C1 = mix(C0.mul(vec3(0.62, 0.7, 0.55)), C0, ss(0.0, 0.75, bud).mul(isCut).add(float(1).sub(isCut)));       // a bud is darker and greener
  // the palette's flower role (sdk/src/shading/palette.js growth.flower): the set this mass of flowers picked (smooth noise over the ground, so a drift is one hue family) at the petal's own light and shade, a small drift per plant; amount 0 keeps the species' colours
  const mh = mats.massNoise(vec2(positionWorld.x, positionWorld.z)), tg = mats.pickSet(U.flowerR, U.flowerCum, mh).mul(float(0.92).add(fract(hsh.mul(7.31)).mul(0.16))), lum = dot(C1, vec3(0.2126, 0.7152, 0.0722)), tlum = max(dot(tg, vec3(0.2126, 0.7152, 0.0722)), 0.05);
  const C = mix(C1, tg.mul(lum.div(tlum)), U.flowerCum.w.mul(isCut.add(isDisc)).mul(float(1).sub(P9.w))).toVar('pC');
  const aoC = mix(float(0.42), float(1), ao);

  // ---- light: the normal faces the viewer (double sided), relief from the height, transmission and sheen as emission
  const nW = normalize(V.N.r).mul(faceDirection).toVar('nW'), vdir = normalize(cameraPosition.sub(positionWorld)).toVar('vdir');
  // three flips normalNode by faceDirection itself; nW (flipped here) is only for the emission terms
  const nv0 = transformNormalToView(normalize(V.N.r)), sp = TSL.positionView, dpx = dFdx(sp), dpy = dFdy(sp), r1 = cross(dpy, nv0), r2 = cross(nv0, dpx), det = dot(dpx, r1), dhx = dFdx(h), dhy = dFdy(h);
  const grad = r1.mul(dhx).add(r2.mul(dhy)).mul(det.sign()).div(max(det.abs(), 1e-9));
  // bounded: on thin or grazing geometry det goes to zero and the classic |det| N - grad form normalises a zero vector (NaN, black specks)
  const pert = grad.mul(0.006), pl = length(pert), nB = normalize(nv0.sub(pert.mul(min(float(1), float(0.8).div(max(pl, 1e-6))))));
  const trans = P9.x.mul(isCut), sheen = P9.y;
  /*
 * U.sun points toward the sun (materials.js), so light comes through when the face the eye sees is turned from the sun and the eye looks toward it; the three terms below had the sign
 * the other way round (petals glowed seen from the sun's side, the sheen lit faces turned from it).
 * every term below is lit by each light in the lighting model (Ld: toward that light, its colour and shadow; was emission x U.sunCol from U.sun, so petals glowed in
 * shadow and at night): petalLight's own back-light (petalBlock 0) and the block (petalBlock 1) both, the glow faded off the rims (the skin's facing), the velvet sheen as the skin's rim
 */
  const tCol = pow(max(C, vec3(0.0001)), vec3(1.7)).mul(1.5);   // light through a petal is deeper and more saturated than its face
  // thin edges let more light through, and against the light the outline glows (a rim)
  const edgeK = mix(ss(0.62, 1.0, abs(xsS)), ss(0.7, 1.0, r.div(max(R, 0.05))), isFl).mul(isCut).mul(float(1).sub(P9.w.mul(0.7))).toVar('pedge');
  const rim = pow(max(float(1).sub(abs(dot(nW, vdir))), 0), 3), lineK = float(1).sub(line.mul(0.45));
  const own = (Ld) => {
    const thru = clamp(dot(nW, Ld).negate().add(0.25).div(1.25), 0, 1), fwd = clamp(dot(vdir, Ld).negate(), 0, 1);
    const emT = tCol.mul(U.petalLight).mul(trans).mul(thru).mul(fwd.mul(fwd).mul(0.65).add(0.35)).mul(lineK).mul(aoC);
    const emR = tCol.mul(U.petalLight).mul(trans).mul(rim.mul(0.8).add(edgeK.mul(0.6))).mul(fwd.mul(0.75).add(0.25)).mul(0.55).mul(aoC);
    return emT.mul(float(1).add(edgeK.mul(0.9))).add(emR).mul(SK.facing).mul(PB.oneMinus()).mul(float(1).sub(dbgOn));
  };
  const dbg = U.petalDebug, isD = (k) => float(dbg.greaterThan(k - 0.5)).mul(float(dbg.lessThan(k + 0.5)));
  const dbgOn = max(max(isD(1), isD(2)), isD(4));
  m.colorNode = mix(C.mul(aoC), vec3(0.18), dbgOn);
  /* the translucent block as the sheet's light-through, mixed in by PB (0 the petal's own back-light; 1 is the block: thin sheet for petals and leaves, mode 1 the thick body, mode 2 the far wrap) */
  const PB = TSL.uniform(0), TB = translucentNodes(env, { mode: 0, strength: 1.15, thinness: 0.74, distortion: 0.35, sharpness: 2.4, wrap: 0.4, ambient: 0.22, variation: 0.3, scale: 0.05, tint: 0.4 }, { p: positionWorld, N: nW, V: vdir, edge: edgeK });
  const SK = skinNodes(env, { skinRimPower: 3, skinFront: SKIN_FRONT_PETAL }, { block: TB, base: C, p: positionWorld, N: nW, V: vdir, ao: aoC, scale: U.petalLight.mul(trans).mul(lineK).mul(PB).mul(float(1).sub(dbgOn)), extra: own,
    rimColour: mix(C, vec3(1), 0.35).mul(sheen).mul(isCut.add(isDisc.mul(0.3))).mul(float(1).sub(dbgOn)), rimK: U.petalLight.mul(0.35), keepColour: true });
  SK.install(m); declareLight(m, { translucency: () => 0.55 * U.petalLight.value, mode: 0, cutout: { kind: 'opacity', coverage: null } });   /* a petal lets a little more through than a leaf (thinner); its cut is the opacityNode, no JS mask yet: solid in the tracer */
  m.emissiveNode = nW.mul(0.5).add(0.5).mul(isD(1)).add(vec3(alpha).mul(isD(2))).add(vec3(pB.y, ign(), part.div(3)).mul(isD(4)));   // debug 1 = world normal, 2 = alpha
  m.normalNode = nB;
  m.roughnessNode = mix(mix(P9.z, float(0.75), isDisc.add(isSolid.mul(0.5))), float(1), isD(3));   // debug 3 = no gloss
  m.opacityNode = alpha.mul(float(pB.y.greaterThan(ign()).or(pB.y.greaterThan(0.999))));
  return { material: m, tex, refresh, blend: PB, block: TB, skin: SK };
}
