// The shared materials of the botany recipes. Three shaders for everything that grows, whatever the species:
//   bark   solid (3D) procedural bark, stretched along the branch, no UVs; its look is a row of numbers per bark kind (bark.js)
//   card   leaves, needles, fronds, petals, blossoms, fruit, flower heads: an SDF cut in a card, family and shape read from the shape table (shapes.js); seasons, wind flutter, translucency
//   blob   the soft contact shadow under a tree
// plus the impostor material (impostor.js uses it). A species or a flower is ATTRIBUTES (per-vertex colours, shape ids) and a row in a table, never a new shader: the WGSL is the same for the whole arboretum.
// Wind: hierarchical, through the shared wind field of the recipes (env.wind.at(p) = an acceleration): the trunk bends with the gust sampled at the tree's foot (weight height^1.7), each branch
// adds its own sway from the local field, each leaf flutters. Colliders (env.colliders.apply) push low flexible vertices out of the way, so a ball or a walker bends the low branches.
import { SHAPES, TABLE_W, TABLE_H, tableData } from './shapes.js';
import { BARKS, BARK_W, BARK_H, barkTableData, REAL_ROW } from './bark.js';
import { barkKleinNodes, KLEIN_NODES, rekeyOn } from './bark-klein.js'; import { barkReal } from './bark-real.js';
import { detailLayers, shadowLean } from '../../shading/detail-layers.js';   /* the surface layers on the kit's bark, its shadow lean */   /* the switch and the Bark detail slider are two shared uniforms */
import { compileStack, shadingMode, STACKS, material } from '../../shading/index.js';
import { createThin } from '../thin-enlarge.js';
import { closeDetail, barkSwitchU as closeSwitchU, pixelAt } from '../../shading/close-detail.js'; import { newLook } from '../../shading/look-rounds.js'; import { viewLight } from '../../shading/view-light.js'; import { BARK_STRETCH } from './bark-klein.js';
import { leafLight, LEAF_SPEC, KV, KW, declareLeaf, crossCrown } from './leaf-light.js';   /* the leaf's light-through is the translucent block, thin mode */

export function createMaterials(env) {
  const { THREE, TSL, wind, colliders } = env;
  const { Fn, If, uniform, attribute, float, vec2, vec3, vec4, mix, sin, cos, pow, normalize, cross, dot, length, max, min, abs, clamp, floor, fract, step, sqrt, atan: atan2, exp, mod, texture, positionGeometry, normalGeometry,
    varyingProperty, transformNormalToView, faceDirection, positionWorld, cameraPosition, mx_noise_float, mx_worley_noise_float, screenCoordinate, select, log } = TSL;
  const PI = Math.PI, TAU = Math.PI * 2;
  // smoothstep that is safe with the edges in either order (WGSL leaves smoothstep(a, b, x) with a >= b undefined, and on D3D it is NaN)
  const smoothstep = (e0, e1, x) => { const a = float(e0), b = float(e1), t = clamp(float(x).sub(a).div(b.sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };

  // ---------------------------------------------------------------- tables as textures (shape rows, bark rows); rebuilt when new shapes are registered
  const mkTable = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
  const shapeTex = mkTable(tableData(), TABLE_W, TABLE_H), barkTex = mkTable(barkTableData(), BARK_W, BARK_H);
  let nShapes = SHAPES.length, nBarks = BARKS.length;
  let sidSeen = -1;
  const refreshTables = () => { if (SHAPES.length !== sidSeen) { sidSeen = SHAPES.length; U.bractSid.value = SHAPES.findIndex((s) => s.id === 'bract'); }   /* the shape the climbers' bracts are cut from: the palette's bract role recolours it */
    if (SHAPES.length !== nShapes) { shapeTex.image.data.set(tableData()); shapeTex.needsUpdate = true; nShapes = SHAPES.length; } if (BARKS.length !== nBarks) { barkTex.image.data.set(barkTableData()); barkTex.needsUpdate = true; nBarks = BARKS.length; } };
  const shapeRow = (sid, j) => texture(shapeTex, vec2((j + 0.5) / TABLE_W, sid.add(0.5).div(TABLE_H)));
  const barkRow = (kid, j) => texture(barkTex, vec2((j + 0.5) / BARK_W, kid.add(0.5).div(BARK_H)));
  const atlasTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1, THREE.RGBAFormat); atlasTex.needsUpdate = true;      // the hook for species atlases painted later (see setSpeciesAtlas): a 1x1 transparent dummy until then

  // ---------------------------------------------------------------- uniforms shared by every botany material
  const U = {
    season: uniform(new THREE.Vector4(0, 0, 0, 1)),            // x autumn colour, y leaves fallen, z blossom, w fruit ripeness
    sun: uniform(new THREE.Vector3(-0.45, 0.8, -0.3).normalize()),    // the direction toward the sun (for the light through leaves and petals; setSun's callers pass it so)
    leafVar: uniform(1),                                               // the leaf card's own variety: per-leaf value, hue, tilt and gloss, clumps (0: every leaf of a plant alike)
    sunCol: uniform(new THREE.Color(1.0, 0.86, 0.66)),
    trans: uniform(1), windGain: uniform(1), flutter: uniform(1), atlasMix: uniform(0), groundY: uniform(0), colMargin: uniform(0.14),
    growDur: uniform(4.5), petalLight: uniform(1), petalBump: uniform(1), petalDebug: uniform(0),   // flowers: seconds a plant takes to grow in and open, back-lit petal strength (their hue comes from the palette's flower role, below)
    thinOn: uniform(0), thinCam: uniform(new THREE.Vector3()),   // thin and enlarge: 1 while a field drives it from the camera (treefield.js), 0 everywhere else (the impostor bake, the lab stages)
    snow: uniform(0),                                         // snow lying on leaves, needles and branches (setSeason('snow')): whitens their upper faces, more at the crown's top
    crownLight: uniform(1),
    wet: uniform(0), lichen: uniform(1),                      // the kit's bark (sdk/src/shading): wetness everywhere (weather; a tree's own 'wet' attribute adds to it), and a dial on every kind's lichen
  };
  /*
 * THE LEAF'S LIGHT THROUGH is the translucent block (materials/blocks/translucent.js), thin mode, ONE uniform set for every card of every tree and shrub of this botany
 * (B.set({ leafBlock: {...} }) moves its knobs; B.set({ translucency }) is the Leaf translucency slider: U.trans scales it, as it scaled the old terms).
 * It replaces two hand-made terms: the back lobe of the emissive glow (0.35 s^2 + 0.65 s^8 on the eye-to-sun angle s) and the sun through each leaf in LeafLight below (saturate(-face . L) x 1.7).
 * KW is the ratio of the old lobe's mean to the block's over 40,000 random leaves.
 * and the beech against the sun: the translucent part came out at 0.70 of the old one, mean luminance -12 to -18 %); 8.1 is that, measured on the crowns, so a crown reads as it did
 * the crown's own occlusion multiplies the block, mix(0.12, 1, smoothstep(0.15, 0.7, ao)), so deep leaves get little and the crown keeps its holes and depth; the
 * any-view ambient term is down to 0.15 so the glow is the lobe, the rim and the thin outer layer; KV 16 re-measured (20 gave +10 to +14 % mean) on the crowns) and gains a lobe against the sun that the old any-view term never had
 */
  const LL = leafLight(env);   /* the spec, the uniforms and KV, KW live in leaf-light.js, shared with the grove engine (one source of truth for leaf light) */
  const thin = createThin(env, { from: 9, to: 30, floor: 0.45, cap: 1.7 });      // the foliage ladder, set from the tier by treefield.js: the cards kept at `to`, and how much larger each is drawn
  // ---------------------------------------------------------------- the palette's roles as uniforms leaf: up to 3 sets of young, mature and autumn colours; bract: 3 sets; flower: 8 sets. *Cum: x, y, z the running share of the sets before the last (2 = beyond, never picked; the flower's 4th to 7th shares in flowerCum2), w the amount 0..1 (0: the species' own colours). A MASS picks its set (smooth noise over the ground at massSz, so a bed or a tree group is one hue family) and each plant drifts a little.
  const rowU = () => uniform(new THREE.Color(1, 1, 1));
  Object.assign(U, { leafCum: uniform(new THREE.Vector4(2, 2, 2, 0)), bractCum: uniform(new THREE.Vector4(2, 2, 2, 0)), flowerCum: uniform(new THREE.Vector4(2, 2, 2, 0)), flowerCum2: uniform(new THREE.Vector4(2, 2, 2, 2)), massSz: uniform(7), bractSid: uniform(-1), leafLift: uniform(0),
    leafM: [rowU(), rowU(), rowU()], leafY: [rowU(), rowU(), rowU()], leafA: [rowU(), rowU(), rowU()], bractR: [rowU(), rowU(), rowU()], flowerR: Array.from({ length: 8 }, rowU) });
  const h2n = (v) => fract(sin(dot(v, vec2(12.9898, 78.233))).mul(43758.5453));
  const massNoise = (xz) => { const gp = xz.div(U.massSz), gi = floor(gp), gf = fract(gp), uu = gf.mul(gf).mul(vec2(3, 3).sub(gf.mul(2))), n = mix(mix(h2n(gi), h2n(gi.add(vec2(1, 0))), uu.x), mix(h2n(gi.add(vec2(0, 1))), h2n(gi.add(vec2(1, 1))), uu.x), uu.y); return clamp(n.sub(0.5).mul(1.9).add(0.5), 0, 1); };
  const pickSet = (rows, cum, mh, cum2 = rows === U.flowerR ? U.flowerCum2 : null) => { const th = [cum.x, cum.y, cum.z, ...(cum2 ? [cum2.x, cum2.y, cum2.z, cum2.w] : [])]; let c = rows[0]; for (let i = 1; i < rows.length; i++) c = mix(c, rows[i], step(th[i - 1], mh)); return c; };
  const ambient = (c) => c;
  // A FOREST'S OWN COLOURS: the leaf sets and a bark colour read per object, so one forest can take the scene's palette, a Library palette, its own swatches or its species' own colours while its neighbour does otherwise, in the same shaders. A mesh with userData.leafSet (leafSetOf below) uses its own; any other mesh the palette's (U above).
  /* own(f, palette): this object's value f(set) when it carries a set that names one, else the palette's value (a mesh without its own set follows the palette, as before) */
  const own = (seed, f, palette) => uniform(seed).onObjectUpdate(({ object }) => { const s = object?.userData.leafSet, v = s ? f(s) : null; return v ?? palette(); });
  const LS = {
    M: [0, 1, 2].map((i) => own(new THREE.Color(1, 1, 1), (s) => s.M?.[i], () => U.leafM[i].value)), Y: [0, 1, 2].map((i) => own(new THREE.Color(1, 1, 1), (s) => (s.M ? s.Y?.[i] : null), () => U.leafY[i].value)),
    A: [0, 1, 2].map((i) => own(new THREE.Color(1, 1, 1), (s) => (s.M ? s.A?.[i] : null), () => U.leafA[i].value)),
    cum: own(new THREE.Vector4(2, 2, 2, 0), (s) => s.cum, () => U.leafCum.value), lift: own(0, (s) => s.lift, () => U.leafLift.value),
    bark: own(new THREE.Color(1, 1, 1), (s) => s.bark, () => undefined), barkOn: own(0, (s) => (s.bark ? 1 : 0), () => 0),
  };
  /** a forest's resolved colours (forest-colours.js leafSet) as the per-object values: colours made once, not every frame */
  const leafSetOf = (set) => { if (!set) return null; const C = (h) => (h ? new THREE.Color(h) : null), rows = (a) => (a ? a.map(C) : null);
    return { M: rows(set.M), Y: rows(set.Y ?? set.M), A: rows(set.A ?? set.M), cum: new THREE.Vector4(...(set.cum ?? [2, 2, 2, 0])), lift: set.lift ?? 0, bark: C(set.bark) }; };
  /** the bark swatch over a bark colour: its own grain kept (the colour's lightness), its hue and value the swatch's */
  const barkSwatch = (c) => { const lw = vec3(0.2126, 0.7152, 0.0722); return mix(c, LS.bark.mul(dot(c, lw).div(max(dot(LS.bark, lw), 0.02))).mul(0.85), LS.barkOn); };

  // ---------------------------------------------------------------- the vertex program shared by bark and cards
  const mkVar = (type, name) => ({ w: varyingProperty(type, name), r: varyingProperty(type, name) });
  const V = { N: mkVar('vec3', 'bN'), T: mkVar('vec3', 'bT'), P: mkVar('vec3', 'bP'), uv: mkVar('vec2', 'bUV'), code: mkVar('float', 'bCode'), phase: mkVar('float', 'bPhase'), col: mkVar('vec3', 'bCol'), ao: mkVar('float', 'bAO'), aut: mkVar('float', 'bAut'), hash: mkVar('float', 'bHash'), fade: mkVar('float', 'bFade'), kind: mkVar('float', 'bKind'), amp: mkVar('float', 'bAmp'), pA: mkVar('vec4', 'bPA'), pB: mkVar('vec4', 'bPB') };   // petals pack their varyings (WebGPU allows 16): pA = (u, v, code, hash), pB = (ao, fade, bloom, phase)

  const yawOf = (iAux) => iAux.x;
  // grow-in and bloom, per instance (iAux.y): 0 = as built (flowers: their own share of buds and half-open heads), < 0 = held at that bloom (-1 open .. 0 bud), > 0 = grows in from wind time iAux.y - 1:
  // the plant rises from its foot, then its buds open, each instance over its own few seconds (U.growDur, +-20 %), so a field never opens all at once
  const growOf = (iAux) => {
    const iy = iAux.y, h = fract(sin(iAux.w.mul(91.7).add(7.13)).mul(43758.5453)).toVar('gh'), isPos = float(iy.greaterThan(1e-4)), isNeg = float(iy.lessThan(-1e-4)), isZero = float(1).sub(isPos).sub(isNeg);
    // a seed of 2 or more (iAux.w) asks for a fully open flower (a hero on a stage); otherwise the plant's own share of buds and half-open heads
    const target = mix(float(1).sub(step(h, 0.3).mul(0.2)).sub(step(h, 0.17).mul(0.35)).sub(step(h, 0.07).mul(0.37)), float(1), step(1.5, iAux.w));
    const g = clamp(wind.U.time.sub(iy.sub(1)).div(U.growDur.mul(fract(h.mul(13.7)).mul(0.4).add(0.8))), 0, 1).toVar('gg');
    const rise = mix(mix(float(1), smoothstep(0, 0.45, g).mul(0.97).add(0.03), isPos), float(1), step(3.5, iAux.w));
    const bloom = isNeg.mul(clamp(iy.negate(), 0, 1)).add(isZero.mul(target)).add(isPos.mul(target).mul(smoothstep(0.32, 1, g)));
    return { rise, bloom, g, isPos };
  };
  const rotAxis = (v, a, c, s) => v.mul(c).add(cross(a, v).mul(s)).add(a.mul(dot(a, v).mul(float(1).sub(c))));
  const vertexProgram = (mode, AT = null) => Fn(() => {   // AT: an attribute store (attributes.js) for a card material that answers to touch (touchCard)
    let tchN = null;                                                                     // the touch card carries 'touched' in the bAmp varying (no fragment reads bAmp; a 17th varying is over WebGPU's 16)
    const isCard = mode === true || mode === 'petal', isPetal = mode === 'petal';
    const iPos = attribute('iPos', 'vec4'), iAux = attribute('iAux', 'vec4'), aUV = attribute('aUV', 'vec4'), aWind = attribute('aWind', 'vec4'), aCol = attribute('aCol', 'vec4');
    let nrm = normalGeometry;
    const P0 = positionGeometry.toVar('p0'), O = iPos.xyz, S = iPos.w, yaw = yawOf(iAux), cy = cos(yaw), sy = sin(yaw), gr = growOf(iAux);
    const rotY = (v) => vec3(v.x.mul(cy).add(v.z.mul(sy)), v.y, v.z.mul(cy).sub(v.x.mul(sy)));
    const code = aUV.z, fam = mod(code, 8), cat = mod(floor(code.div(8)), 4);
    const p = P0.toVar('pl'), hk = float(0).toVar('hk'), flagBlossom = float(0).toVar('fb'), always = float(0).toVar('al');
    if (isPetal) {
      // a petal turns about the line through its base (aHinge.xyz, axis aAxis.xyz) by the angle it still has to open (aWind.w x (1 - bloom)), and grows from a bud; kinds: petal, sepal, caducous sepal, centre, static
      const aAx = attribute('aAxis', 'vec4'), aHinge = attribute('aHinge', 'vec4'), kd = aAx.w, kind = floor(kd), delay = kd.sub(kind), dh = delay.mul(0.65);
      const b = clamp(gr.bloom.sub(dh).div(float(1).sub(dh)), 0, 1).toVar('pb');
      const isPet = float(kind.lessThan(0.5)), isSep = float(kind.greaterThan(0.5)).mul(float(kind.lessThan(1.5))), isCad = float(kind.greaterThan(1.5)).mul(float(kind.lessThan(2.5))), isCen = float(kind.greaterThan(2.5)).mul(float(kind.lessThan(3.5)));
      // a petal opens at its own moment (its hash, mostly in order round the flower), unfolds from the base to the tip like cloth, and settles with a small damped overshoot
      const sheetV = step(aUV.z, 127.5).mul(clamp(aUV.y, 0, 1)), bp = clamp(b.sub(fract(aHinge.w).mul(0.4)).div(0.6), 0, 1).toVar('pbp'), bv = clamp(bp.sub(sheetV.mul(0.3)).div(0.7), 0, 1);
      const eo = float(1).sub(exp(bv.mul(-5)).mul(cos(bv.mul(5.2)))), bo = mix(b, eo, isPet);
      // buds form behind the growth front: a later head (its delay) grows in from nothing as the plant rises, then opens
      // nothing waits at its final place: every piece (leaves, stalks, bracts, stamens, later heads) arrives at its delay along the front, from nothing, with a damped settle
      const ga = clamp(gr.g.sub(delay.mul(0.55)).div(0.22), 0, 1), appear = mix(float(1), float(1).sub(exp(ga.mul(-5)).mul(cos(ga.mul(5.2)))), gr.isPos).toVar('pap');
      const turns = isPet.add(isSep).add(isCad), ang = aWind.w.mul(float(1).sub(bo)).negate().mul(turns), c = cos(ang), sn = sin(ang), A = normalize(aAx.xyz);
      // a bud is compact: petals a third of their size, sepals and bracts growing with it, the disc or the stamens small until the flower opens
      const sc0 = isPet.mul(mix(float(0.3), float(1), smoothstep(0, 0.6, bp))).add(isSep.mul(mix(float(0.75), float(1), smoothstep(0, 0.4, b)))).add(isCad.mul(float(1).sub(smoothstep(0.55, 0.9, b)))).add(isCen.mul(mix(float(0.15), float(1), b))).add(float(1).sub(isPet).sub(isSep).sub(isCad).sub(isCen));
      const sc = sc0.mul(appear);
      p.assign(aHinge.xyz.add(rotAxis(P0.sub(aHinge.xyz), A, c, sn).mul(sc)));
      nrm = rotAxis(normalGeometry, A, c, sn);
      V.pA.w.assign(vec4(aUV.x, aUV.y, aUV.z, fract(aHinge.w))); V.pB.w.assign(vec4(aWind.z, iAux.z, mix(b, float(1), float(kind.greaterThan(2.5))), aUV.w));
    } else if (isCard) {
      const aHinge = attribute('aHinge', 'vec4'), hinge = aHinge.xyz, hf = floor(aHinge.w.div(2)), h = aHinge.w.sub(hf.mul(2));
      hk.assign(h); flagBlossom.assign(mod(hf, 2)); always.assign(floor(hf.div(2)).div(3));
      const sea = U.season, evergreen = float(aWind.w.lessThan(-0.5));
      // foliage: leaves fall progressively (a threshold per leaf), young leaves are small in the blossom season; blossom: opens progressively; fruit: swells with ripeness
      const bareK = smoothstep(h.sub(0.18), h.add(0.18), sea.y.mul(1.4).sub(0.2)), young = float(1).sub(sea.z.mul(0.62).mul(flagBlossom));
      const sFol = mix(float(1).sub(bareK), float(1), evergreen).mul(young);
      const amtB = max(always, sea.z), sBlo = smoothstep(h.mul(0.5), h.mul(0.5).add(0.5), amtB), sFru = smoothstep(0.0, 0.35, sea.w.add(h.sub(0.5).mul(0.6)));
      const isF = float(cat.lessThan(0.5)), isB = float(cat.greaterThan(0.5)).mul(float(cat.lessThan(1.5))), isR = float(cat.greaterThan(1.5)).mul(float(cat.lessThan(2.5)));
      const sc = isF.mul(sFol).add(isB.mul(sBlo)).add(isR.mul(sFru)).add(float(1).sub(isF).sub(isB).sub(isR));
      const dth = length(O.add(rotY(hinge).mul(S)).sub(U.thinCam)), hth = fract(sin(aUV.w.mul(311.7).add(h.mul(127.1)).add(17.3)).mul(43758.5453)), ts = mix(float(1), thin.scale(dth, hth), U.thinOn.mul(isF.add(isB)));      // thin and enlarge: a leaf or blossom card far from the camera stands or goes by its own hash, and the ones that stand are larger
      p.assign(hinge.add(P0.sub(hinge).mul(sc).mul(ts)));
      V.hash.w.assign(h); V.aut.w.assign(aWind.w);
    }
    // instance: grow-in from the foot, scale, yaw about the vertical, translate
    const wp0 = O.add(rotY(p.mul(gr.rise)).mul(S)).toVar('wp0');
    // ---- wind: trunk bend from the gust at the foot, branch sway from the local field, leaf flutter
    const g0 = wind.at(O.add(vec3(0, 4, 0))), gv = wind.at(wp0), gm = clamp(length(g0.xz).div(26).mul(2.4), 0.12, 1.2);
    const bend = g0.mul(aWind.x.mul(0.036).mul(U.windGain)).mul(vec3(1, 0.25, 1));
    const flex = aCol.a, swK = isPetal ? 0.0016 : 0.011, bobK = isPetal ? 0.002 : 0.012;   // a flower head moves as one piece with its stem (the bend above); its own parts barely shift
    const sway = gv.mul(flex.mul(swK).mul(U.windGain)).add(vec3(0, sin(wind.U.time.mul(1.7).add(aUV.w)).mul(flex.mul(bobK)).mul(gm), 0));
    const wp = wp0.add(bend).add(sway).toVar('wp');
    if (isPetal) {
      // a petal moves slowly and is heavily damped: two slow sines, never a flutter
      const nW = rotY(nrm), ph = aUV.w, tt = wind.U.time, tipness = clamp(aUV.y, 0, 1);
      const fl = aWind.y.mul(U.flutter).mul(gm).mul(tipness.mul(0.8).add(0.2)).mul(sin(tt.mul(1.3).add(ph.mul(3.1)).add(dot(wp0, vec3(0.9, 0.4, 0.7)))).mul(0.7).add(sin(tt.mul(2.1).add(ph)).mul(0.3)));
      wp.addAssign(nW.mul(fl));
    } else if (isCard) {
      const nW = rotY(nrm), ph = aUV.w, tt = wind.U.time, tipness = clamp(aUV.y, 0, 1);
      const fl = aWind.y.mul(U.flutter).mul(gm).mul(tipness.mul(0.8).add(0.2)).mul(sin(tt.mul(float(6.5).add(ph.mul(0.7).mod(3))).add(ph.mul(3.1)).add(dot(wp0, vec3(0.9, 0.4, 0.7)))).add(sin(tt.mul(11.3).add(ph)).mul(0.4)));
      wp.addAssign(nW.mul(fl)).addAssign(vec3(fl.mul(0.4), 0, fl.mul(0.3)));
      if (AT) {                                                                          // attributes: a touch stirs the leaves (a slow rustle over the flutter, its size eased by the store's damped 'touched') and brightens them a little
        const tch = AT.attr('touched', attribute('iAttr', 'vec4').x).toVar('tch'), sw = sin(tt.mul(1.7).add(ph.mul(5.1))).mul(0.6).add(sin(tt.mul(2.9).add(ph.mul(2.3)).add(dot(wp0, vec3(0.5, 0.3, 0.6)))).mul(0.4));
        const sa = sw.mul(tch).mul(AT.hub.U.stir).mul(aWind.y.mul(2.5).add(0.03)).mul(tipness.mul(0.7).add(0.3)); wp.addAssign(nW.mul(sa)).addAssign(vec3(sa.mul(0.5), sa.mul(0.2), sa.mul(0.4))); tchN = tch;
      }
    }
    // ---- colliders: low flexible vertices are pushed out of a ball, a hand or a walking capsule (the camera)
    if (colliders) {
      const low = float(1).sub(smoothstep(2.2, 3.8, wp.y.sub(U.groundY))), colF = clamp(flex.mul(1.6).sub(0.1), 0, 1).mul(low);
      If(colF.greaterThan(0.01), () => { const q = colliders.apply(wp, U.colMargin); wp.assign(mix(wp, q, colF)); });
    }
    if (mode === 'kit' && AT) tchN = AT.attr('wet', attribute('iAttr', 'vec4').x);         // the kit's bark carries the tree's 'wet' in bAmp (the bark fragment has no other use for it)
    V.N.w.assign(normalize(rotY(nrm))); V.col.w.assign(pow(aCol.rgb, vec3(2.2)));
    if (!isPetal) { V.ao.w.assign(aWind.z); V.phase.w.assign(aUV.w); V.fade.w.assign(iAux.z); V.amp.w.assign(tchN ?? flex); }
    if (isPetal) { void 0; }
    else if (isCard) { V.uv.w.assign(vec2(aUV.x, aUV.y)); V.code.w.assign(code.add(0.05).add(massNoise(vec2(O.x, O.z)).mul(0.4))); }   /* the palette's mass, from where the plant stands, rides in the fraction of the card code (0.05 to 0.45: the fragment rounds the code, so the integer is unharmed, and WebGPU's 16 varyings are not exceeded) */
    else { V.T.w.assign(rotY(vec3(aUV.x, aUV.y, aUV.z))); V.P.w.assign((mode === 'kit' ? rotY(P0) : P0).mul(0.9).add(vec3(iAux.w.mul(7.3), iAux.w.mul(3.1), iAux.w.mul(5.9)))); V.kind.w.assign(aUV.w); if (mode === 'kit' && KB.ownHas) V.uv.w.assign(vec2(P0.y, aWind.w)); if (mode === 'kit') V.hash.w.assign(fract(sin(dot(vec3(iPos.x, iPos.z, iAux.w), vec3(12.9898, 78.233, 37.719))).mul(43758.5453))); }   // the kit's bark keeps P in the frame of N and T (its bump gradient is exact in that frame)
    void fam;
    return wp;
  })();

  // ---------------------------------------------------------------- helpers for the fragment programs
  const ign = () => fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));      // interleaved gradient noise: a cheap ordered dither for LOD cross-fades
  const pc = (t) => t.mul(t).mul(float(3).sub(t.mul(2)));
  const ss = (a, b, x) => { const t = clamp(x.sub(a).div(b.sub(a)), 0, 1); return pc(t); };
  const hash1 = (x) => fract(sin(x.mul(127.1).add(31.7)).mul(43758.5453));

  // ---------------------------------------------------------------- the card fragment: the SDF of every family, in ONE function evaluated once (a .toVar()), so alpha and colour share it
  const lvl = (t) => t.level(0);                                      // explicit LOD: sampling in a branch is then legal (no implicit derivatives)
  const cardFn = Fn(() => {
    // the code is an integer in a varying: round it (interpolation gives 23.9999, and mod 8 of that read a leaf pixel as a flower head: the sparkle on close leaves)
    const u = V.uv.r.x, v = V.uv.r.y, code = floor(V.code.r.add(0.5)).toVar('cardCode'), fam = mod(code, 8).toVar('fam'), sid = floor(code.div(32)).toVar('sid');
    const R0 = lvl(shapeRow(sid, 0)).toVar('R0'), R1 = lvl(shapeRow(sid, 1)).toVar('R1'), R2 = lvl(shapeRow(sid, 2)).toVar('R2'), R3 = lvl(shapeRow(sid, 3)).toVar('R3'), R4 = lvl(shapeRow(sid, 4)).toVar('R4'), R5 = lvl(shapeRow(sid, 5)).toVar('R5');
    const W = R0.y, peak = R0.z, b1 = R0.w, b2 = R1.x, lobes = R1.y, lobeD = R1.z, serr = R1.w, tipC = R2.xyz, tipMix = R2.w, veinC = R3.xyz, veinS = R3.w, underC = R4.xyz, underM = R4.w, x1 = R5.x, x2 = R5.y, x3 = R5.z, x4 = R5.w;
    const alpha = float(0).toVar('alpha'), vein = float(0).toVar('vein'), grad = float(0).toVar('grad'), shade = float(1).toVar('shade'), centre = float(0).toVar('centre'), eps = float(0.05);
    const hsh = V.hash.r, col0 = V.col.r, aut = V.aut.r, ao = V.ao.r, season = U.season;
    // family 0: a leaf / petal / bell outline w(v) = W sin(pi v^a)^b with its widest point at `peak`, pinnate lobes and teeth
    If(fam.lessThan(0.5), () => {
      const t = clamp(v, 0.0005, 1), a = log(0.5).div(log(max(peak, 0.05))), sn = sin(pow(t, a).mul(PI)), bb = mix(b1, b2, smoothstep(peak.sub(0.08), peak.add(0.08), t));
      const lob = float(1).sub(lobeD.mul(float(0.5).sub(cos(t.mul(lobes).mul(TAU)).mul(0.5))).mul(smoothstep(0.1, 0.3, t)).mul(float(1).sub(smoothstep(0.85, 1, t))).mul(step(0.5, lobes)));
      const teeth = float(1).add(serr.mul(abs(fract(t.mul(13)).sub(0.5)).mul(2).sub(0.5)));
      const w = W.mul(pow(max(sn, 0), bb)).mul(lob).mul(teeth).toVar('w0'), au = abs(u);
      alpha.assign(smoothstep(w.add(eps), w.sub(eps), au).mul(step(0.0005, w)));
      const mid = smoothstep(0.05, 0.0, au), vc = select(x1.greaterThan(0.5), x1, float(6)), sl = abs(fract(t.mul(vc).sub(au.mul(0.55)).add(0.5)).sub(0.5));
      vein.assign(max(mid.mul(0.9), smoothstep(0.09, 0.0, sl).mul(smoothstep(w, w.mul(0.2), au)).mul(0.8)).mul(step(0.5, x1.add(1))));
      grad.assign(t);
    });
    // family 1: palmate, lobes fanning from a point at v = cy (maple, plane, ivy, geranium, fan palm); the card is 1.24 wide for its length so x = u * 0.62
    If(fam.greaterThan(0.5).and(fam.lessThan(1.5)), () => {
      const cy = float(0.38), x = u.mul(0.62), y = v.sub(cy), r = length(vec2(x, y)), th = atan2(x, y), n = max(lobes, 1.0), spread = float(2.15).mul(float(1).sub(float(n.greaterThan(8)).mul(0.25))), dl = spread.div(max(n.sub(1), 1)), m = n.sub(1).mul(0.5);
      const j = clamp(floor(th.div(dl).add(m).add(0.5)), 0, n.sub(1)), psi = th.sub(j.sub(m).mul(dl)), rel = abs(j.sub(m)).div(max(m, 0.5)), Rmax = float(0.62).mul(float(1).sub(rel.mul(0.22)));
      const sinus = smoothstep(0, dl.mul(0.5), abs(psi)), Rl = Rmax.mul(float(1).sub(lobeD.mul(pow(sinus, 1.4)))).mul(float(1).add(serr.mul(abs(fract(th.mul(7)).sub(0.5)).mul(2).sub(0.5))));
      const outside = float(abs(th).greaterThan(m.mul(dl).add(dl.mul(0.6)))), R = mix(Rl, float(0.2).mul(float(1).sub(smoothstep(2.4, 3.1, abs(th)).mul(0.5))), outside);
      alpha.assign(smoothstep(R.add(eps.mul(0.7)), R.sub(eps.mul(0.7)), r).mul(step(0.01, r.add(0.05))));
      const ray = smoothstep(0.1, 0.0, abs(sin(psi.mul(0.9)).mul(r.mul(6)))), sec = smoothstep(0.1, 0.0, abs(fract(r.mul(9).add(abs(psi).mul(2.4))).sub(0.5)));
      vein.assign(max(ray.mul(0.9), sec.mul(0.35)).mul(step(r, R)));
      grad.assign(clamp(r.div(0.62), 0, 1)); centre.assign(smoothstep(0.17, 0.02, r).mul(x3));     // x3: a dark horseshoe zone for geraniums
    });
    // family 2: a sprig of needles fanning from the base
    If(fam.greaterThan(1.5).and(fam.lessThan(2.5)), () => {
      const x = u.mul(0.5), r = length(vec2(x, v)), th = atan2(x, v), n = max(x1, 2), sp = x2, dl = sp.mul(2).div(n.sub(1)), j = clamp(floor(th.add(sp).div(dl).add(0.5)), 0, n.sub(1)), thj = j.mul(dl).sub(sp);
      const Lj = float(0.72).add(hash1(j.add(sid.mul(3.7))).mul(0.28)).mul(float(1).sub(abs(thj).div(sp).mul(x4).mul(0.6))), d = r.mul(abs(sin(th.sub(thj)))), wdt = x3.mul(float(1).sub(r.div(Lj).mul(0.75)));
      alpha.assign(smoothstep(wdt.add(0.012), wdt.sub(0.004), d).mul(step(r, Lj)).mul(step(0.02, r)));
      grad.assign(clamp(r.div(Lj), 0, 1));
    });
    // family 3: a rachis with leaflet pairs (and leaflets on each pinna): palm fronds, jacaranda, ferns
    If(fam.greaterThan(2.5).and(fam.lessThan(3.5)), () => {
      const t = clamp(v, 0, 1), s = abs(u), prof = sin(pow(t, 0.8).mul(PI)).mul(0.9).add(0.1), Lm = max(min(prof.mul(float(1).sub(t.mul(0.15))), 1), 0.05), q = fract(t.mul(x1).sub(s.mul(x2).mul(x1).mul(0.5)).add(0.5)).sub(0.5);
      const rel = clamp(s.div(Lm), 0, 1.2), hw1 = x3.mul(0.5).mul(pow(max(float(1).sub(rel.mul(rel)), 0), 0.7)), pin = smoothstep(hw1.add(0.08), hw1.sub(0.04), abs(q)).mul(step(s, Lm));
      const ssv = fract(s.div(Lm).mul(max(x4, 1)).add(0.25)).sub(0.5), second = smoothstep(0.5, 0.2, length(vec2(ssv, q.div(max(hw1.mul(2), 0.05)).mul(0.6)))).mul(step(s, Lm));
      const rach = smoothstep(0.04, 0.015, s).mul(step(t, 0.995));
      alpha.assign(max(mix(pin, second, step(0.5, x4)), rach)); vein.assign(rach); grad.assign(t);
    });
    // family 4: a blossom seen from the front: n petals round a centre (v runs -0.5..0.5 on these cards)
    If(fam.greaterThan(3.5).and(fam.lessThan(4.5)), () => {
      const p = vec2(u.mul(0.5), v), r = length(p).mul(2), th = atan2(p.x, p.y), n = max(x1, 3), c = abs(cos(th.mul(n).mul(0.5))), R = float(0.7).add(float(0.3).mul(pow(c, 0.6))).mul(float(1).sub(x2.mul(pow(float(1).sub(c), 7)))).mul(0.96);
      alpha.assign(smoothstep(R.add(0.06), R.sub(0.04), r)); grad.assign(clamp(r, 0, 1));
      vein.assign(smoothstep(0.1, 0.0, abs(sin(th.mul(n).mul(0.5)))).mul(smoothstep(0.1, 0.5, r)).mul(0.6)); centre.assign(smoothstep(x3.add(0.06), x3.sub(0.02), r));
    });
    // family 5: a lit ball (fruit, bud, berry): the shading is baked into `shade`
    If(fam.greaterThan(4.5).and(fam.lessThan(5.5)), () => {
      const p = vec2(u.mul(0.5), v).mul(2), r2 = dot(p, p), z = sqrt(max(float(1).sub(r2), 0)), nL = normalize(vec3(p.x, p.y, z)), l = normalize(vec3(-0.45, 0.65, 0.6));
      alpha.assign(smoothstep(1.0, 0.9, sqrt(r2))); shade.assign(float(0.3).add(float(0.8).mul(max(dot(nL, l), 0))).add(pow(max(dot(nL, normalize(l.add(vec3(0, 0, 1)))), 0), 24).mul(0.3)));
      grad.assign(mx_noise_float(vec3(p.mul(9), V.phase.r)).mul(0.5).add(0.5)); centre.assign(0);
    });
    // family 6: a daisy / sunflower head: ray petals round a disc of florets on a golden-angle spiral
    If(fam.greaterThan(5.5).and(fam.lessThan(6.5)), () => {
      const p = vec2(u.mul(0.5), v).mul(2), r = length(p), th = atan2(p.x, p.y), n = max(x1, 5), dr = max(x3, 0.1), rel = clamp(r.sub(dr).div(max(float(1).sub(dr), 0.05)), 0, 1);
      const wdt = float(0.8).mul(pow(max(float(1).sub(rel), 0), 0.35)).add(0.08), ang = abs(sin(th.mul(n).mul(0.5))), ray = smoothstep(wdt.add(0.2), wdt.sub(0.1), ang).mul(step(dr.mul(0.7), r)).mul(step(r, 0.99));
      // florets on equal-area rings (ring j holds ~4 pi (j + 0.5) of them, each ring turned by the golden angle: the spiral rows of a sunflower) -- a constant-time stand-in for the exact Vogel spiral
      const M = max(x2, 3), rr = clamp(r.div(dr), 0, 1), q = rr.mul(rr).mul(M), j = floor(q), nj = floor(float(4 * Math.PI).mul(j.add(0.5)).add(0.5)), aa = fract(th.div(Math.PI * 2).add(j.mul(0.381966))).mul(nj), kid = j.mul(37).add(floor(aa));
      const sp = dr.div(M.mul(1.4142)), du = fract(aa).sub(0.5).mul(float(Math.PI * 2).mul(max(rr, 0.04)).mul(dr).div(max(nj, 1))), dv = fract(q).sub(0.5).mul(dr.div(max(rr, 0.05).mul(2).mul(M))), dmin = length(vec2(du, dv));
      const flo = smoothstep(sp.mul(0.5), sp.mul(0.28), dmin), inDisc = float(r.lessThan(dr));
      alpha.assign(max(ray, inDisc.mul(smoothstep(dr, dr.sub(0.03), r)))); centre.assign(inDisc.mul(flo)); vein.assign(inDisc.mul(float(1).sub(flo))); grad.assign(rel);
      shade.assign(mix(float(1), float(0.55).add(hash1(kid).mul(0.5)), inDisc));
    });
    // family 7: five leaflets cut out of a square card: one in the middle, four round it at 0.42 of the half card, each an ellipse of 0.56 x 0.31 turned its own way; the nearest wins, the edge softened over 0.78..1 (alpha to coverage), and each leaflet takes a value of its own (a crown of many leaves, not flakes)
    If(fam.greaterThan(6.5), () => {
      const q = vec2(u, v.mul(2).sub(1)), best = float(9).toVar('lfBest'), bid = float(0).toVar('lfId');
      TSL.Loop(5, ({ i }) => {
        const fk = float(i), h = fract(sin(hsh.mul(91.3).add(fk.mul(17.7))).mul(43758.5)), hb = fract(sin(hsh.mul(57.1).add(fk.mul(31.3))).mul(24634.6)).mul(PI);
        const ang = fk.sub(1).mul(1.5708).add(h.mul(0.9)), d = q.sub(vec2(cos(ang), sin(ang)).mul(0.42).mul(step(0.5, fk))), ca = cos(hb), sa = sin(hb);
        const dd = length(vec2(ca.mul(d.x).add(sa.mul(d.y)), sa.negate().mul(d.x).add(ca.mul(d.y))).div(vec2(0.56, 0.31)));
        If(dd.lessThan(best), () => { best.assign(dd); bid.assign(fk); });
      });
      alpha.assign(float(1).sub(smoothstep(0.78, 1.0, best))); grad.assign(clamp(best, 0, 1).mul(0.6));
      shade.assign(float(0.74).add(hash1(bid.add(hsh.mul(37.3))).mul(0.52)));
    });
    // ---- colour: the card's tint, the shape's tip colour and veins, the underside, then the season
    const back = float(faceDirection.lessThan(0)), catv = mod(floor(code.div(8)), 4), isFol = float(catv.lessThan(0.5)), isFruit = float(catv.greaterThan(1.5)).mul(float(catv.lessThan(2.5)));
    const c = mix(col0, tipC.mul(col0.add(0.25).mul(0.9)), grad.mul(tipMix)).toVar('cc');
    c.assign(mix(c, veinC.mul(col0.add(0.35)), vein.mul(veinS)));
    c.assign(mix(c, underC.mul(col0.add(0.3)).mul(0.9), back.mul(underM)));
    // THE PALETTE'S ROLES (sdk/src/shading/palette.js growth): the leaf of a tree, the bract of a climber, the blossom of a tree take the colour of the set their mass picked, at their own lightness (lifted halfway to the set's own, so pink reads pink, not mauve); the amount 0 keeps the species' colours. The leaf's autumn is the set's autumn colour.
    const mh = clamp(V.code.r.sub(code).sub(0.05).div(0.4), 0, 0.999), lum3 = (q) => dot(q, vec3(0.2126, 0.7152, 0.0722)), l0 = lum3(c), kL = float(0.55).mul(float(1).sub(LS.lift)), drift = float(0.94).add(fract(dot(col0, vec3(17.3, 31.7, 53.1))).mul(0.12));
    const yg = smoothstep(0.55, 1.0, fract(dot(col0, vec3(91.3, 47.7, 23.1)))).mul(0.75), tgtL = mix(pickSet(LS.M, LS.cum, mh), pickSet(LS.Y, LS.cum, mh), yg).mul(drift).toVar('tgtL'), tgtA = pickSet(LS.A, LS.cum, mh).toVar('tgtA');
    const isBr = float(abs(sid.sub(U.bractSid)).lessThan(0.5)), isBl = float(catv.greaterThan(0.5)).mul(float(catv.lessThan(1.5))), tgtX = mix(pickSet(U.bractR, U.bractCum, mh), pickSet(U.flowerR, U.flowerCum, mh), isBl).mul(drift), wX = U.bractCum.w.mul(isBr).add(U.flowerCum.w.mul(isBl));
    c.assign(mix(c, tgtL.mul(clamp(l0.div(max(lum3(tgtL), 0.05)).mul(kL).add(float(1).sub(kL)), 0.2, 1.3)), LS.cum.w.mul(isFol)));
    c.assign(mix(c, tgtX.mul(clamp(l0.div(max(lum3(tgtX), 0.05)).mul(kL).add(float(1).sub(kL)), 0.2, 1.3)), wX));
    const a = clamp(season.x.mul(1.25).sub(hsh.mul(0.3)), 0, 1).mul(float(aut.greaterThan(-0.5))).mul(isFol), fall = mix(autumnColor(aut, hsh.add(sin(V.phase.r).mul(0.15))), tgtA, LS.cum.w).mul(float(0.7).add(hsh.mul(0.6)));
    c.assign(mix(c, fall.mul(float(1).add(vein.mul(0.25))), a));
    const isHead = float(fam.greaterThan(5.5)).mul(float(fam.lessThan(6.5))), isBlo = float(fam.greaterThan(3.5)).mul(float(fam.lessThan(4.5))), isPal = float(fam.greaterThan(0.5)).mul(float(fam.lessThan(1.5)));
    c.assign(mix(c, tipC.mul(0.95), centre.mul(isHead))); c.assign(mix(c, tipC.mul(0.22), vein.mul(isHead)));        // a head's florets and the dark gaps between them
    c.assign(mix(c, tipC.mul(0.85).add(vec3(0.06, 0.03, 0)), centre.mul(isBlo)));                                  // a blossom's centre
    c.assign(mix(c, c.mul(vec3(0.46, 0.38, 0.28)), centre.mul(isPal)));                                            // a geranium's dark zone
    c.assign(c.mul(shade));
    c.assign(mix(c, vec3(0.12, 0.3, 0.05).mul(shade), isFruit.mul(float(1).sub(clamp(season.w.mul(1.2).add(hsh.mul(0.2)), 0, 1)))));   // unripe fruit is green
    // species atlas hook (painted later through the queue): tile = shape id on an 8 x 16 grid; atlasMix 0 = procedural only
    const tile = vec2(mod(sid, 8), floor(sid.div(8))), at = lvl(texture(atlasTex, tile.add(vec2(u.mul(0.5).add(0.5), clamp(v, 0, 1))).div(vec2(8, 16)))), am = U.atlasMix.mul(at.a);
    c.assign(mix(c, at.rgb.mul(col0.add(0.5)), am)); alpha.assign(mix(alpha, at.a, U.atlasMix));
    return vec4(c, alpha);
  });
  const autumnColor = (code, h) => {
    const t = clamp(code.add(h.sub(0.5).mul(0.4)), 0, 1), yel = vec3(0.64, 0.46, 0.04), org = vec3(0.62, 0.22, 0.03), red = vec3(0.42, 0.04, 0.02);
    return mix(mix(yel, org, smoothstep(0.1, 0.5, t)), red, smoothstep(0.5, 0.95, t));
  };

  // ---------------------------------------------------------------- the card material
  const makeCard = (AT = null) => {
  const card = new THREE.MeshStandardNodeMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  card.name = AT ? 'botany-card-touch' : 'botany-card'; card.positionNode = vertexProgram(true, AT); card.alphaToCoverage = true; card.alphaTest = 0.3; card.transparent = false;
  declareLeaf(card, () => U.trans.value, { kind: 'sdf', coverage: null });   /* the leaf's light for the tracer; the SDF cut has no JS mask yet, so the tracer keeps the card solid */
  {
    const fr = cardFn().toVar('frag'), N = V.N.r, ao = V.ao.r, catv = mod(floor(floor(V.code.r.add(0.5)).div(8)), 4), isFol = float(catv.lessThan(0.5)), isFruit = float(catv.greaterThan(1.5)).mul(float(catv.lessThan(2.5)));
    // THE LEAF CARD: a crown is many leaves, each its own. Per leaf (its card hash, no new varying: WebGPU's 16 are spent) a value and a hue of its own (sun-yellowed to blue-green), a tilt of its own (each leaf catches the light as a facet over the crown's soft normal), a gloss of its own; per clump (world noise at about 0.7 m) a lighter or darker mass, so a crown reads as clumps with depth between them. U.leafVar dials all of it (0:
    const hsh = V.hash.r, h2 = fract(hsh.mul(7.31).add(0.17)), h3 = fract(hsh.mul(13.7).add(0.53)), h4 = fract(hsh.mul(3.13).add(0.71)), lv = U.leafVar.mul(isFol);
    const clump = mx_noise_float(positionWorld.mul(1.45)).toVar('clump'), tH = hsh.sub(0.5).add(clump.mul(0.3));
    const tone = vec3(float(1).add(tH.mul(0.2)), float(1).add(tH.mul(0.05)), float(1).sub(tH.mul(0.3))).mul(float(0.8).add(h2.mul(0.4)).add(clump.mul(0.2)));
    const c = mix(fr.rgb, fr.rgb.mul(tone), lv).toVar('leafC');
    const Nl = normalize(N.add(vec3(h2, h3, h4).sub(0.5).mul(lv.mul(0.95)))).toVar('leafN');
    // light through the leaf (two-sided): strong where the sun is behind the leaf as the eye sees it (the far side of the crown lit, ours in its shade) and the eye looks toward the sun;
    // weaker deep in the crown (ao), yellower and more saturated than the leaf's face; a faint constant so a backlit edge never goes black. U.sun points toward the sun.
    const BW = LL.nodes({ p: positionWorld, N, V: normalize(cameraPosition.sub(positionWorld)), L: U.sun }), lobe = BW.through.mul(KW);   /* was pow(sunDot, 2) x 0.35 + pow(sunDot, 8) x 0.65 */
    // CROWN SHADE: below 0.2 (a broadleaf's core under its clusters, build.js crownShade; no other plant's ao goes that low) the leaf darkens on past the old floor of a half
    const nsun = dot(Nl, U.sun), behind = clamp(nsun.negate().mul(0.6).add(0.45), 0, 1), deep = ao.mul(ao), aoC = mix(float(0.5), float(1), ao).sub(clamp(float(0.2).sub(ao), 0, 0.2).mul(1.6)).mul(mix(float(1), pow(ao, 0.6).mul(0.75).add(0.25).mul(float(0.84).add(clump.mul(0.22))), lv));   /* deep in the crown and between clumps darker: the gaps that keep a hedge from reading as wool */
    // + the light a leaf lets through to its shaded side, seen from any angle: as strong as the leaf faces away from the sun, only where the sun reaches it (the outer leaves: deep)
    /* crossW, the sun's way across the crown before it comes through (as LeafLight's crossK below and the grove's): the crown's far side, its soft normal turned fully from the sun, gets a fifth */
    const crossW = mix(float(1), crossCrown(TSL, dot(N, U.sun)), isFol);
    const thru = mix(c, c.mul(vec3(1.04, 1.24, 0.72)), isFol), transl = lobe.mul(mix(float(1), behind.mul(deep).mul(1.5), isFol)).add(clamp(nsun.negate(), 0, 1).mul(pow(ao, 1.5)).mul(1.8).mul(isFol)).mul(0.75).add(0.03).mul(U.trans).mul(isFol.mul(0.8).add(0.2));
    const tb = AT ? varyingProperty('float', 'bAmp').mul(AT.hub.U.bright) : null;      // attributes: brighter where touched (the light through the leaf, a little more of its own colour)
    // SNOW: lying on the leaves that face up (the crown's soft normal, so a whole upper mass goes white, not single cards), heavier toward the crown's top (ao), broken by clumps. A conifer's sprays hold it all the way down: on needles the side-facing sprays carry it too, sprig by sprig, only the undersides stay green. It hides the leaf's own colour and its light through, and is matte
    const isNeedle = float(mod(floor(floor(V.code.r.add(0.5))), 8).greaterThan(1.5).and(mod(floor(floor(V.code.r.add(0.5))), 8).lessThan(2.5)));
    const upL = smoothstep(mix(float(0.55), float(0.05), U.snow), mix(float(0.9), float(0.55), U.snow), N.y.add(clump.mul(0.35)).add(ao.sub(0.6).mul(0.5)));
    const upN = smoothstep(mix(float(0.2), float(-0.5), U.snow), mix(float(0.6), float(0.15), U.snow), N.y.add(clump.mul(0.45))).mul(mix(float(0.5), float(1), step(0.35, h2)));
    const snowK = U.snow.mul(mix(upL.mul(0.8), upN, isNeedle)).toVar('snowK');
    const snowC = vec3(0.86, 0.88, 0.92).mul(float(0.9).add(h2.mul(0.1)));
    const cS = mix(c, snowC, snowK);
    // THE LEAF LIGHT OF HIS HILLS-WEBGPU. On foliage (fk; U.crownLight 0 brings back the old look): the shading normal is mix(the leaf card's own face turned to the eye, the crown's soft normal, 0.62), so a crown shades as one soft volume (no turn by faceDirection: the soft normal never flips); the crown's ao (0.14 at the core, build.js crownAO) darkens the sky's light only (aoNode); and in the light model below, wrapped diffuse plus the sun through each leaf, saturate(-face. L) x (0.9, 1, 0.28) x 1.7, which turns yellow-lime and is shadowed like the sun, never an emissive. The face comes from the derivatives of the view position (exact for a flat card, no varying spent).
    const fk = isFol.mul(U.crownLight).toVar('crownK'), pv = TSL.positionView, cq = cross(TSL.dFdx(pv), TSL.dFdy(pv)), nq0 = cq.div(max(length(cq), 1e-12));
    const leafQ = nq0.mul(select(dot(nq0, pv).greaterThan(0), float(-1), float(1))).toVar('leafQ'), nSoft = normalize(mix(leafQ, normalize(transformNormalToView(N)), 0.62));
    const clumpF = mix(float(1), float(0.84).add(clump.mul(0.22)), lv);
    card.colorNode = AT ? cS.mul(mix(aoC, clumpF, fk)).mul(float(1).add(tb.mul(0.4))) : cS.mul(mix(mix(aoC, aoC.mul(0.35).add(0.65), snowK), clumpF, fk));
    card.aoNode = mix(float(1), ao, fk);
    card.emissiveNode = thru.mul(U.sunCol).mul(AT ? transl.mul(crossW).add(tb.mul(0.9)) : transl.mul(crossW)).mul(mix(float(0.55), float(1), ao)).mul(0.55).mul(float(1).sub(snowK)).mul(float(1).sub(fk)).add(AT ? thru.mul(U.sunCol).mul(tb).mul(0.5).mul(fk) : vec3(0));
    if (THREE.PhysicalLightingModel) {
      const gate = mix(float(1), mix(float(0.45), float(1), smoothstep(0.08, 0.5, ao)), fk), tint = vec3(0.9, 1.0, 0.28), kT = fk.mul(float(1).sub(snowK)).mul(1 / PI);   /* gate: deep in a crown the sun is mostly blocked even where a shadow map is too coarse to say so */
      class LeafLight extends THREE.PhysicalLightingModel {
        direct(data, builder) {
          const lc = data.lightColor.mul(gate); super.direct({ ...data, lightColor: lc }, builder);
          const nL = dot(TSL.normalView, data.lightDirection), wrap = clamp(nL.mul(0.85).add(0.15), 0, 1).sub(clamp(nL, 0, 1)), BV = LL.nodes({ p: positionWorld, N: leafQ, V: normalize(TSL.positionView.negate()), L: data.lightDirection });   /* the block in view space, the sun through the leaf: was tq = saturate(-leafQ. L) */
          // the sun through the leaf: as shadowed (the sunlit rim), or at least the sun carried leaf to leaf through the crown (a leaf passes a fifth of it on, which a shadow map, treating leaves as opaque, cannot know; the crown's ao stands for the leaves in the way):
          const raw = data.lightNode?.baseColorNode ?? data.lightColor, lt = max(data.lightColor, raw.mul(pow(ao, 1.2).mul(0.6)));
          /*
 * the sun crosses the crown before it comes through a leaf: on the crown's far side (its soft normal turned fully from the sun) it crossed
 * all of it, near the silhouette a short way (the edges glow); was none, so a back-lit crown read as bright as a front-lit one. The same rule as the grove (leaf-light.js crossCrown).
 * And a leaf passes on no more than the sun gives its lit face: the block x KV is capped at 1 (the Lambert light of a face turned to the sun); it reached about 2, so a shaded leaf outshone a sunlit one
 */
          const crossK = crossCrown(TSL, dot(normalize(TSL.cameraViewMatrix.mul(vec4(N, 0)).xyz), data.lightDirection));   /* N is world (the vertex program's rotY) */
          data.reflectedLight.directDiffuse.addAssign(lt.mul(tint.mul(min(BV.through.mul(KV), 1).mul(crossK).mul(U.trans).mul(mix(float(0.12), float(1), smoothstep(0.15, 0.7, ao))))).add(lc.mul(wrap)).mul(TSL.diffuseColor.rgb).mul(kT));
        }
      }
      card.setupLightingModel = () => new LeafLight();
    }
    // CENTROID: every varying of the card material is read at the centroid of the covered samples
    const build0 = card.build;
    card.build = function (builder) {
      const g0 = builder.getVaryingFromNode;
      builder.getVaryingFromNode = function (...a) { const v = g0.apply(this, a); if (env.leafCentroid !== false && v && !v.interpolationType && !/^(int|uint|ivec|uvec)/.test(v.type ?? '')) { v.interpolationType = 'perspective'; v.interpolationSampling = 'centroid'; } return v; };
      return build0.call(this, builder);
    };
    card.opacityNode = fr.a.mul(float(V.fade.r.greaterThan(ign()).or(V.fade.r.greaterThan(0.999))));
    card.shadowNode = TSL.Fn(() => { fr.a.lessThan(0.3).discard(); return TSL.vec4(0, 0, 0, 1); })();   // the sun's shadow pass: the leaf's own outline, not the card
    card.maskShadowNode = fr.a.greaterThanEqual(0.3);   // the same outline for three r183+, whose shadow pass reads maskShadowNode and no longer material.shadowNode
    card.normalNode = mix(transformNormalToView(Nl), nSoft.mul(faceDirection), fk);   // three-compat turns a normalNode by faceDirection: the soft crown normal is turned back

    card.roughnessNode = mix(mix(mix(float(0.72), float(0.6).add(h3.mul(0.28)), lv), float(0.32), isFruit), float(0.85), snowK);
  }
  return card;
  };
  const card = makeCard(), touchCards = new Map();
  /** the leaf card that answers to touch, for a family with an attribute store (attributes.js): its instances carry iAttr (x = the store index; geometry.js instancedGeometry extra) */
  const touchCard = (AT) => { let m = touchCards.get(AT); if (!m) { m = makeCard(AT); touchCards.set(AT, m); } return m; };

  /* snow on a branch: a line along the top of every limb and twig (the normal facing up), thicker as the snow is deeper, caught in the furrows first (h: the bark's height, low in a furrow) */
  const snowOn = (col, n, h) => { const k = U.snow.mul(smoothstep(mix(float(0.75), float(0.25), U.snow), mix(float(0.95), float(0.6), U.snow), n.y.add(float(0.5).sub(h).mul(0.25)))); return mix(col, vec3(0.84, 0.86, 0.9), k); };

  // ---------------------------------------------------------------- KLEIN BARK: over the procedural colour and height, where the kind has a set (has) and the switch is on (KB.on). The colour stays the row's own (ridge and groove colours; the tree's palette and bark swatch ride on it as before); KB.detail scales the ratio and the relief.
  const KN = barkKleinNodes(THREE, TSL), KB = KN.K;
  const kleinBark = (kind, cA, cB, col, h) => { if (!KLEIN_NODES) return { col, h, amt: float(0), dt: float(1) }; if (KB.ownHas) return { col, h, amt: float(0), dt: max(KB.detail, 0) };   /* its pictures' taps, times 0, are left out */
    const s = KN.triSample(V.P.r.mul(1.7), normalize(V.N.r), kind), amt = KB.on.mul(s.has), dt = max(KB.detail, 0);
    const rg = mix(vec3(1), s.ratio, dt), ring = lvl(barkRow(kind, 4)).x; /* palms and other ringed kinds keep their procedural leaf-scar banding: */
    return { col: mix(col, mix(mix(cB, cA, 0.55), col, ring).mul(rg), amt), h: mix(h, float(0.5).add(s.height.sub(0.5).mul(dt)), amt), amt, dt }; };
  // ---------------------------------------------------------------- the bark material: solid noise stretched along the branch; the bump normal comes from the screen-space derivatives of the height
  const bark = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
  bark.name = 'botany-bark'; bark.positionNode = vertexProgram(false);
  {
    const barkFn = Fn(() => {
      const kid = V.kind.r, B0 = lvl(barkRow(kid, 0)).toVar('B0'), B1 = lvl(barkRow(kid, 1)).toVar('B1'), B2 = lvl(barkRow(kid, 2)).toVar('B2'), B3 = lvl(barkRow(kid, 3)).toVar('B3'), B4 = lvl(barkRow(kid, 4)).toVar('B4');
      const rf = B0.x, st = B0.z, sc = B0.w, lent = B1.x, patch = B1.y, pscale = B1.z, crack = B1.w, cA = B2.xyz, cB = B3.xyz, ring = B4.x, rfreq = B4.y;
      const T = normalize(V.T.r).toVar('T'), P = V.P.r.mul(sc).toVar('P');
      const squash = (q) => q.add(T.mul(dot(q, T)).mul(st.sub(1)));                      // compress along the branch: features run long
      const qs = squash(P).toVar('qs'), n1 = mx_noise_float(qs.mul(rf)).toVar('n1'), n2 = mx_noise_float(qs.mul(rf.mul(2.3)).add(vec3(7.1, 3.3, 1.7))).toVar('n2');
      const h0 = pow(float(1).sub(abs(n1)), 2.5).mul(0.7).add(n2.mul(0.15)).add(0.15).toVar('h0');
      const fis = smoothstep(0.25, 0.7, h0), plates = mx_worley_noise_float(squash(P.mul(1.6)).mul(2.0)).toVar('wor'), plate = smoothstep(0.0, 0.22, plates);
      const col = mix(cB, cA, mix(fis, plate, crack.mul(step(0.55, crack)))).toVar('bc');
      const pn = mx_noise_float(squash(P.mul(pscale)).add(vec3(3.3, 9.1, 2.2))).toVar('pn'), pt = smoothstep(0.45, 0.6, pn.mul(0.5).add(0.5).add(mx_noise_float(P.mul(pscale).mul(4.0)).mul(0.08)));
      col.assign(mix(col, mix(cA, cB, pt), patch));
      const lq = P.mul(2.6).add(T.mul(dot(P, T)).mul(5.5)), ln = mx_noise_float(lq.mul(1.8)).mul(0.5).add(0.5), dash = smoothstep(0.7, 0.8, ln).mul(lent);
      col.assign(mix(col, vec3(0.03, 0.025, 0.02), dash.mul(0.9)));
      const ang = atan2(V.P.r.x, V.P.r.z), hh = dot(V.P.r, T), dia = abs(sin(hh.mul(rfreq).add(ang.mul(3)))).mul(abs(sin(hh.mul(rfreq).sub(ang.mul(3))))), band = smoothstep(0.35, 0.8, dia);
      col.assign(mix(col, mix(cB, cA, band), ring));
      return vec4(col, h0);
    });
    const fr = barkFn().toVar('barkFrag'), B0 = lvl(barkRow(V.kind.r, 0)), B2 = lvl(barkRow(V.kind.r, 2)), B3c = lvl(barkRow(V.kind.r, 3)), B4 = lvl(barkRow(V.kind.r, 4)), rd = B0.y, kb0 = kleinBark(V.kind.r, B2.xyz, B3c.xyz, fr.rgb, fr.a), kb = { ...kb0, col: mix(kb0.col, vec3(0.6, 0.15, 0.6).mul(kb0.h.mul(1.6)), clamp(KB.rdebug, 0, 1)) }, h = kb.h;   /* rdebug: botany bark draws h in magenta (grove draws grey) */
    bark.colorNode = barkSwatch(snowOn(kb.col.mul(V.col.r).mul(mix(float(0.62), float(1), V.ao.r).sub(clamp(float(0.25).sub(V.ao.r), 0, 0.25).mul(1.6))).mul(float(0.8).add(h.mul(0.45))).mul(float(1).sub(float(1).sub(h).mul(KB.depth.max(0).min(1.5)).mul(0.4))), normalize(V.N.r), h));   /* the furrows darken with Bark depth (cavity) */
    // bump: perturb the normal with the derivatives of the height (Mikkelsen)
    const sp = TSL.positionView, dpx = TSL.dFdx(sp), dpy = TSL.dFdy(sp), nv = normalize(transformNormalToView(normalize(V.N.r))), r1 = cross(dpy, nv), r2 = cross(nv, dpx), det = dot(dpx, r1), dhx = TSL.dFdx(h), dhy = TSL.dFdy(h);
    const grad = r1.mul(dhx).add(r2.mul(dhy)).mul(det.sign()).div(max(det.abs(), 1e-6));
    // bounded (as the petals'): where det goes to zero the |det| N - grad form normalised a zero vector into NaN specks on thin twigs seen edge-on
    const pert = grad.mul(rd.mul(0.03)).mul(mix(float(1), kb.dt, kb.amt)).mul(KB.depth.max(0).mul(2).add(1)), pl = length(pert);   /* Bark depth deepens the relief (0: as before) */
    bark.normalNode = normalize(nv.sub(pert.mul(min(float(1), float(0.8).div(max(pl, 1e-6))))));
    bark.roughnessNode = mix(B2.w, B2.w.mul(0.5), B4.z).mul(mix(float(1), float(1.12).sub(h.mul(0.24)), kb.amt));
  }

  // ---------------------------------------------------------------- the bark through the shading kit: the same table row, drawn as the kit's bark stack: furrows from ridged noise as an exact bump, cross cracks for plated kinds, patches, lichen (the row's new lichen column), grit, and wet (U.wet, or the tree's 'wet' attribute when the field has a store: barkKit(AT)). One shader for every kind, as before. ?shading=classic keeps the bark above. the stack is the Library's oak bark by role: a saved scene keeps its pinned version Variation: the material's ranges live in these uniforms, and each tree picks its values from its own seed (bHash, from iAux.w), so neighbouring oaks differ in hue, value, roughness, lichen, age and wetness while sharing one shader and one Library version.
  const VARU = { a: uniform(new THREE.Vector4(0, 0, 0, 0)), b: uniform(new THREE.Vector4(0, 0, 0, 0)), c: uniform(new THREE.Vector4(0, 0, 0, 0)) };
  const setVariation = (vr) => { VARU.a.value.set(vr?.hue ?? 0, vr?.value ?? 0, vr?.roughness ?? 0, 0); VARU.b.value.set(vr?.lichen?.[0] ?? 0, vr?.lichen?.[1] ?? 0, vr?.age?.[0] ?? 0, vr?.age?.[1] ?? 0); VARU.c.value.set(vr?.wet?.[0] ?? 0, vr?.wet?.[1] ?? 0, 0, 0); };
  const barkKits = new Map();
  const barkKit = (AT = null) => {
    let m = barkKits.get(AT); if (m) return m;
    m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 }); m.name = 'botany-bark-kit';
    /* the nodes in setup(M), so the surface layers' re-key builds them again */
    const setup = (m) => { m.positionNode = vertexProgram('kit', AT);
    const kid = V.kind.r, B0 = lvl(barkRow(kid, 0)).toVar('kB0'), B1 = lvl(barkRow(kid, 1)).toVar('kB1'), B2 = lvl(barkRow(kid, 2)).toVar('kB2'), B3 = lvl(barkRow(kid, 3)).toVar('kB3'), B4 = lvl(barkRow(kid, 4)).toVar('kB4');
    const ST = material('bark:oak') ?? STACKS.bark; setVariation(ST.variation);
    const sd = V.hash.r.toVar('kSd'), rHue = fract(sd.mul(17.13)), rVal = fract(sd.mul(31.71)), rLic = fract(sd.mul(53.37)), rAge = fract(sd.mul(71.93)), rWet = fract(sd.mul(97.19)), rRgh = fract(sd.mul(13.57));
    const tilt = rHue.mul(2).sub(1).mul(VARU.a.x), lift = float(1).add(rVal.mul(2).sub(1).mul(VARU.a.y)), age = mix(VARU.b.z, VARU.b.w, rAge).toVar('kAge');
    const shade = (c) => c.mul(vec3(float(1).add(tilt), float(1), float(1).sub(tilt))).mul(lift);
    const T = normalize(V.T.r).toVar('kT'), n = normalize(V.N.r).toVar('kN'), p = V.P.r.mul(B0.w).toVar('kP'), cA = shade(B2.xyz).toVar('kcA'), cB = shade(B3.xyz).toVar('kcB');
    const wetOwn = mix(VARU.c.x, VARU.c.y, rWet), wetIn = max(max(U.wet, AT ? V.amp.r : float(0)), wetOwn);
    const S = compileStack(env, ST, { p, n, toView: (x) => normalize(transformNormalToView(x)), attr: (name) => (name === 'wet' ? wetIn : null),
      inputs: { T, stretch: B0.z, ridgeFreq: B0.x, depth: B0.y.mul(0.03), cA, cB, crack: B1.w.mul(float(1).add(age.mul(0.6))), crackFreq: float(3.2), crackStretch: min(B0.z.mul(3), float(1)), patch: B1.y.mul(float(1).add(age.mul(0.4))), pscale: B1.z, lichen: B4.w.mul(U.lichen).add(mix(VARU.b.x, VARU.b.y, rLic)) },
      base: { roughness: clamp(mix(B2.w, B2.w.mul(0.5), B4.z).add(rRgh.mul(2).sub(1).mul(VARU.a.z)), 0.05, 1) } });
    const K = S.kit;
    // the row's own marks over the stack: lenticel dashes (birch, cherry) and leaf-base rings (palms), as the classic bark draws them
    const lq = p.mul(2.6).add(T.mul(dot(p, T)).mul(5.5)), dash = smoothstep(0.74, 0.84, K.fractal(lq.mul(1.8), float(1), float(2), float(0.5), float(0)).x).mul(B1.x);
    const ang = atan2(V.P.r.x, V.P.r.z), hh = dot(V.P.r, T), dia = abs(sin(hh.mul(B4.y).add(ang.mul(3)))).mul(abs(sin(hh.mul(B4.y).sub(ang.mul(3))))), band = smoothstep(0.35, 0.8, dia);
    const col = mix(mix(vec3(S.color), vec3(0.03, 0.025, 0.02), dash.mul(0.9)), mix(cB, cA, band), B4.x).toVar('kcol');
    /* its relief is the height's screen derivatives (the classic bark's bump), mixed over the stack's normal where the kind has a set */
    /* the SamG bark stack and the Scales, Weathering and Lichen sliders on the one surface engine (detail-layers.js), as the grove's bark draws them (trees.js kleinAt): compiled only while one is up */
    const kk = kleinBark(kid, cA, cB, col, S.values.furrows.d.x), LY = KB.layersHas ? detailLayers(TSL, THREE, null, { L: KB.layers, p: V.P.r, size: float(1), axis: vec3(0, 1, 0), cavity: clamp(float(1).sub(kk.h), 0, 1) }) : null, kh = LY ? kk.h.add(LY.height) : kk.h, sp = TSL.positionView, dpx = TSL.dFdx(sp), dpy = TSL.dFdy(sp), nv = normalize(transformNormalToView(n)), r1 = cross(dpy, nv), r2 = cross(nv, dpx), det = dot(dpx, r1);
    const grad = r1.mul(TSL.dFdx(kh)).add(r2.mul(TSL.dFdy(kh))).mul(det.sign()).div(max(det.abs(), 1e-6)), /* black specks); it eases away there and the close detail takes over (Before: as it was) */
    magK = mix(float(1), clamp(pixelAt(TSL, TSL.positionWorld).mul(1.7 * 512 * 1.6), 0.08, 1), closeSwitchU(TSL).mul(KB.fine.min(1))), pert = grad.mul(B0.y.mul(0.03)).mul(kk.dt).mul(magK).mul(KB.depth.max(0).mul(2).add(1)), kn = normalize(nv.sub(pert.mul(min(float(1), float(0.8).div(max(length(pert), 1e-6))))));
    m.colorNode = barkSwatch(snowOn((LY ? LY.apply(kk.col) : kk.col).mul(V.col.r).mul(mix(float(0.62), float(1), V.ao.r).sub(clamp(float(0.25).sub(V.ao.r), 0, 0.25).mul(1.6))).mul(float(0.8).add(kh.mul(0.45))).mul(float(1).sub(float(1).sub(kh).mul(KB.depth.max(0).min(1.5)).mul(0.4))), n, kh));
    m.normalNode = KLEIN_NODES ? normalize(mix(S.normalView, kn, max(kk.amt, KB.depth.max(0).min(1)))) : S.normalView;   /* with Bark depth the furrows' own deeper bump takes over from the stack's (Original too) */ m.roughnessNode = KLEIN_NODES ? S.roughness.mul(mix(float(1), float(1.12).sub(kh.mul(0.24)), kk.amt)) : S.roughness; m.userData.stack = S; if (S.output) m.outputNode = S.output;
    if (LY) m.roughnessNode = clamp(m.roughnessNode.add(LY.rough), 0.05, 1);
    /*
 * the barks at real sizes (bark.js REAL_BARKS, KIT_REAL) instead of the stack, by KB.own (Env, Bark: New bark);
 * where it is on and has a picture, stays on top; Before is the bark as it was. Compiled only while it can show (KB.ownHas)
 */
    let bOn = null;   /* where real plates lie the close detail holds back: from 40 cm its ripples covered them */
    if (KB.ownHas) { const code = floor(V.uv.r.y.add(0.5)), rowR = code.add(REAL_ROW), gate = closeSwitchU(TSL).mul(float(1).sub(kk.amt)).mul(step(0.5, code)).mul(KB.own).toVar('rbGate');
    const RB = barkReal(TSL, THREE, { gate, p: V.P.r.div(0.9), T, N: n, face: dot(nv, TSL.positionViewDirection), foot: V.uv.r.x, row: (i) => lvl(barkRow(rowR, i)), a: cA, b: cB, px: pixelAt(TSL, TSL.positionWorld) }), rOn = RB.on.mul(gate).toVar('rbOn'), rg = r1.mul(TSL.dFdx(RB.h)).add(r2.mul(TSL.dFdy(RB.h))).mul(det.sign()).div(max(det.abs(), 1e-6)).toVar('rbG');
    m.colorNode = mix(vec3(m.colorNode), barkSwatch(snowOn(RB.col.mul(V.col.r).mul(mix(float(0.62), float(1), V.ao.r)).mul(RB.ao), n, RB.ao)), rOn); m.roughnessNode = mix(m.roughnessNode, RB.rough, rOn);
    m.normalNode = normalize(mix(vec3(m.normalNode), nv.sub(rg.mul(min(float(1), float(1.4).div(max(length(rg), 1e-6))))), rOn)); bOn = rOn; }
    { const CD = closeDetail(TSL, THREE, { U: KB.close.U, p: V.P.r, axis: T, stretch: BARK_STRETCH, gain: bOn ? mix(mix(float(0.3), float(1), smoothstep(0.1, 0.4, B0.y)), float(0.25), bOn) : mix(float(0.3), float(1), smoothstep(0.1, 0.4, B0.y)) }), c1 = CD.colour(m.colorNode).toVar('kClose');   /* the bark up close, along the branch */
      m.colorNode = c1; m.normalNode = CD.normalView(vec3(m.normalNode)); m.roughnessNode = clamp(m.roughnessNode.add(CD.rough), 0.05, 1); m.emissiveNode = viewLight(TSL, THREE, c1, { U: KB.view.U, h: CD.h, sunK: V.ao.r, skyK: V.ao.r }); }
    shadowLean(TSL, m); };   /* its shadow is position only (detail-layers.js) */
    setup(m); rekeyOn(KB, m, setup).kit = true;
    barkKits.set(AT, m); return m;
  };
  const kitOn = shadingMode(env, 'bark') === 'kit';
  /** the bark for a field: the kit's (with the field's attribute store, so 'wet' reaches it) or the classic one */
  const barkFor = (AT = null) => (kitOn ? barkKit(AT) : bark);

  // ---------------------------------------------------------------- the soft contact shadow: a dark disc under a tree (instanced; iPos = x, y, z, radius)
  const blob = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  blob.name = 'botany-blob';
  {
    const iPos = attribute('iPos', 'vec4'), g = positionGeometry, wpos = iPos.xyz.add(vec3(g.x.mul(iPos.w), 0.02, g.z.mul(iPos.w))), rr = length(vec2(g.x, g.z));
    blob.positionNode = wpos; blob.colorNode = vec3(0.02, 0.025, 0.015); blob.opacityNode = smoothstep(1.0, 0.15, rr).mul(0.42).mul(float(iPos.w.greaterThan(0.01))); blob.polygonOffset = true; blob.polygonOffsetFactor = -2;
  }

  return { barkKlein: KB, leafSetOf, card, touchCard, thin, bark: barkFor(), barkClassic: bark, barkKit, barkFor, shading: kitOn ? 'kit' : 'classic', blob, U, V, leafBlock: { set: (k) => LL.set(k) }, shapeRow, barkRow, lvl, cardFn, shapeTex, barkTex, atlasTex, refreshTables, vertexProgram, ign, ss, hash1, ambient, massNoise, pickSet };
}
