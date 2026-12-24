// The procedural kit under the material library: noise, the surface pattern engine, bump from a height, the per-object dial block. Nothing here imports three: the page hands over THREE and TSL (like the other SDK shader modules), and every function is built once per TSL instance. The shader-size rules (CLAUDE.md) are the design: every pattern kind is a JS function inlined into ONE `Fn` per class, reached through a runtime `If` on the `kind` dial, noise is a `Loop`, each reused value is a variable, and nothing about a particular material (colour, roughness, which pattern, how rough) is baked into the code: it all comes from `dials`, ten vec4 uniforms that are refreshed per OBJECT (Node.onObjectUpdate) from `mesh.userData.lensMat`. So a class has ONE shader and ONE material instance however many presets or meshes use it.

/** how the dials are packed (index of the vec4, then the lane) */
import { cacheNodeTypes } from '../weather/util.js';

export const DIAL = {
  color: [0, 'xyz'], rough: [0, 'w'], color2: [1, 'xyz'], rough2: [1, 'w'], color3: [2, 'xyz'], metal: [2, 'w'],
  kind: [3, 'x'], scale: [3, 'y'], amount: [3, 'z'], bump: [3, 'w'], axis: [4, 'xyz'], plank: [4, 'w'],
  clearcoat: [5, 'x'], ccRough: [5, 'y'], sheen: [5, 'z'], sheenRough: [5, 'w'], sheenColor: [6, 'xyz'], space: [6, 'w'],
  transmission: [7, 'x'], thickness: [7, 'y'], attDist: [7, 'z'], ior: [7, 'w'], attColor: [8, 'xyz'], emissive: [8, 'w'],
  seed: [9, 'x'], rvar: [9, 'y'], specular: [9, 'z'], mottle: [9, 'w'],
  wearAge: [10, 'x'], wearCare: [10, 'y'],
  age: [11, 'x'], oxidation: [11, 'y'], edgeWear: [11, 'z'], dirt: [11, 'w'],      // the Weathering block (weathering.js): this object's four knobs, 0 = as authored
};
export const N_DIALS = 12;
/** the pattern kinds (the `kind` dial) */
export const KIND = { none: 0, mottle: 1, concrete: 2, wood: 3, marble: 4, terrazzo: 5, grain: 6, brushed: 7, hammered: 8, patina: 9, weave: 10, pile: 11, felt: 12, leather: 13, frost: 14, ripple: 15, peel: 16, boucle: 17 };
export const KIND_NAME = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k]));

const KITS = new WeakMap();

export function createKit(THREE, TSL) {
  let kit = KITS.get(TSL); if (kit) return kit;
  cacheNodeTypes(THREE);        // three r170 asks every node for its type at every reference: memoise it
  const { Fn, If, Loop, float, vec2, vec3, vec4, uniform, mix, clamp, smoothstep, step, floor, fract, abs, sin, cos, pow, max, min, dot, cross, length, normalize, sign, dFdx, dFdy,
    mx_noise_float, mx_worley_noise_float, positionLocal, positionWorld, normalLocal, normalWorldGeometry: normalWorld, modelScale, cameraViewMatrix } = TSL;
  const PI = Math.PI;

  // ------------------------------------------------------------------ noise (all Fns: one WGSL function each, however often they are called)
  // (a Fn with a layout becomes ONE WGSL function; without one three inlines its body at every call, which is how shaders grow to megabytes)
  const hash13 = Fn(([p_]) => { const p = fract(p_.mul(0.1031)).toVar(); p.addAssign(dot(p, p.zyx.add(31.32))); return fract(p.x.add(p.y).mul(p.z)); }).setLayout({ name: 'lm_hash13', type: 'float', inputs: [{ name: 'p_', type: 'vec3' }] });
  const hash33 = Fn(([p_]) => { const p = fract(p_.mul(vec3(0.1031, 0.103, 0.0973))).toVar(); p.addAssign(dot(p, p.yxz.add(33.33))); return fract(p.xxy.add(p.yxx).mul(p.zyx)); }).setLayout({ name: 'lm_hash33', type: 'vec3', inputs: [{ name: 'p_', type: 'vec3' }] });
  const n01 = (p) => mx_noise_float(p).mul(0.5).add(0.5);
  const fbmN = (oct) => Fn(([p_]) => {
    const p = vec3(p_).toVar(), s = float(0).toVar(), a = float(0.5).toVar();
    Loop(oct, () => { s.addAssign(a.mul(mx_noise_float(p))); p.assign(p.mul(2.02).add(vec3(7.1, 3.3, 11.9))); a.mulAssign(0.5); });
    return clamp(s.mul(1.2).add(0.5), 0, 1);
  }).setLayout({ name: 'lm_fbm' + oct, type: 'float', inputs: [{ name: 'p_', type: 'vec3' }] });
  const fbm2 = fbmN(2), fbm3 = fbmN(3), fbm4 = fbmN(4);

  // ------------------------------------------------------------------ the pattern engine
  // in:  p = a position in metres (object or world), nl = the object-space normal (to pick a plane for 2D patterns), the dials of the pattern
  // out: vec4( mask (towards colour 2), height 0..1, roughness modulation -1..1, mask2 (towards colour 3 / the non-metal share for patina) )
  /** @param kinds the kinds this class can draw: a class contains the code of those only */
  /*
 * fp = the pixel's footprint in pattern units (metres x scale), measured by the caller OUTSIDE the kind branches (a derivative inside them is non-uniform control
 * flow for the per-instance dials, a WGSL error): the fine kinds (wood's rings, pores and seams, boucle's loops) band-limit by it instead of aliasing
 */
  const engine = (kinds, name = 'lm_engine') => Fn(([p_, nl, kind, scale, amount, axis_, plank, seed, fp_]) => {
    const fp = float(fp_).max(1e-6).toVar();
    const q = vec3(p_).mul(scale).add(vec3(seed.mul(17.31), seed.mul(5.77), seed.mul(9.13))).toVar(), amt = float(amount).toVar(), res = vec4(0, 0.5, 0, 0).toVar(), axis = normalize(axis_).toVar();
    const is = (k) => abs(kind.sub(k)).lessThan(0.5);
    const has = (k) => kinds.includes(k);
    // ---- mottled: plaster, clay, glaze, dark oxide. Big soft blotches, fine tooth, a third colour in patches
    if (has(KIND.mottle)) If(is(KIND.mottle), () => {
      const m = fbm3(q.mul(0.9)), f = fbm2(q.mul(7.0)), tr = fbm2(vec3(q.x.mul(2.2), q.y.mul(0.9), q.z.mul(2.2)).add(4.0));
      res.assign(vec4(smoothstep(0.3, 0.72, m).mul(amt), f.mul(0.7).add(tr.mul(0.3)), m.sub(0.5).mul(0.6), smoothstep(0.55, 0.9, fbm2(q.mul(2.3).add(5.0))).mul(0.4)));
    });
    // ---- concrete: cloud, bug holes, fine sand
    if (has(KIND.concrete)) If(is(KIND.concrete), () => {
      const m = fbm3(q.mul(0.8)), f = fbm2(q.mul(14.0)), pores = smoothstep(0.78, 0.88, n01(q.mul(46.0))).mul(smoothstep(0.4, 0.66, fbm2(q.mul(3.0).add(2.0))));
      res.assign(vec4(smoothstep(0.3, 0.75, m).mul(amt).mul(0.6), f.mul(0.6).add(m.mul(0.3)).sub(pores.mul(0.9)).clamp(0, 1), f.sub(0.5).mul(0.25), pores.mul(0.55)));
    });
    // ---- wood: rings around the grain axis, warped, conical (cathedral figure), boards with their own ring centre, long pores
    if (has(KIND.wood)) If(is(KIND.wood), () => {
      const t = dot(q, axis).toVar(), u = q.sub(axis.mul(t)).toVar(), side = normalize(cross(axis, vec3(0, 1, 0.001))).toVar(), up2 = cross(axis, side).toVar();
      const bw = max(plank, 0.0001), across = dot(u, side).div(bw).add(0.5), board = floor(across).mul(step(0.0001, plank)).toVar(), hb = hash33(vec3(board, board.mul(1.7), 3.0)).toVar();
      const uc = u.add(side.mul(hb.x.mul(7.0).add(2.0))).add(up2.mul(hb.y.mul(7.0).add(2.0))).toVar();
      const warp = fbm3(vec3(t.mul(0.18), u.x.mul(0.9), u.y.mul(0.9)).add(hb.z.mul(9.0))).sub(0.5), r = length(uc).add(t.mul(0.05)).add(warp.mul(0.5)).add(fbm2(vec3(t.mul(0.5), uc.x.mul(3.0), uc.z.mul(3.0))).mul(0.05)).toVar();
      /*
 * filtered by the footprint (fp, pattern units a pixel): the ring's sharp fall widens to a pixel and fades to its mean (0.23) once a ring is
 * under ~2 pixels; the pores are finer (3 mm, were 8 mm dashes) and fade to their mean; the seam is never thinner than 1.5 pixels and keeps its darkness (narrower seam, weaker line)
 */
      const wr = fp.mul(16.0), ring = fract(r.mul(16.0)), lateN = pow(ring, 3.0).mul(float(1).sub(smoothstep(float(1).sub(max(wr, 0.07)), 1.0, ring)));
      const late = mix(float(0.23), lateN, float(1).sub(smoothstep(0.25, 0.8, wr))).toVar();
      const pv = float(1).sub(smoothstep(0.25, 0.8, fp.mul(300.0))), pores = mix(float(0.05), smoothstep(0.7, 0.86, n01(axis.mul(t).mul(18.0).add(u.mul(300.0)))).mul(smoothstep(0.38, 0.48, fbm2(q.mul(2.0)))), pv).mul(0.6);
      const sw = max(float(0.035), fp.div(bw).mul(1.5)), fa = fract(across), seam = float(1).sub(smoothstep(0.0, sw, min(fa, float(1).sub(fa)))).mul(step(0.0001, plank)).mul(float(0.035).div(sw));       // the joint between boards
      /* the relief reads a SMOOTH ring (a raised cosine, no cliff: the screen-space bump of the sawtooth's fall drew each ring as a dashed line), faded to flat as the colour is; pores a faint dip */
      const ringH = float(0.5).sub(cos(ring.mul(2 * PI)).mul(0.5)).sub(0.5).mul(float(1).sub(smoothstep(0.15, 0.5, wr)));
      res.assign(vec4(clamp(late.mul(amt).mul(0.85).add(hb.x.sub(0.5).mul(0.3)).add(seam.mul(0.5)), 0, 1), ringH.mul(0.3).sub(pores.mul(0.15)).sub(seam.mul(0.6)).add(0.5), pores.mul(0.2).add(seam.mul(0.2)).sub(0.04), clamp(pores.mul(0.3).add(seam.mul(0.7)), 0, 1)));
    });
    // ---- marble: warped sine veins in two directions, soft clouds
    if (has(KIND.marble)) If(is(KIND.marble), () => {
      const w1 = fbm3(q.mul(0.55)).sub(0.5), w2 = fbm3(q.mul(2.6).add(3.0)).sub(0.5), wid = n01(q.mul(1.3).add(11.0));
      const v1 = q.x.mul(0.28).add(q.y.mul(0.17)).add(q.z.mul(0.11)).add(w1.mul(2.6)).add(w2.mul(0.9)), v2 = q.z.mul(0.37).sub(q.x.mul(0.19)).add(q.y.mul(0.08)).add(w2.mul(2.2)).add(w1.mul(1.4));
      const s1 = float(1).sub(abs(sin(v1.mul(PI)))), vein1 = pow(s1, mix(float(5.0), float(30.0), wid)).add(pow(s1, 2.2).mul(0.16)), vein2 = pow(float(1).sub(abs(sin(v2.mul(PI * 1.7)))), 18.0).mul(0.55), vein = clamp(vein1.add(vein2), 0, 1).mul(smoothstep(0.05, 0.45, fbm2(q.mul(0.7).add(8.0)).add(0.2))).toVar();
      res.assign(vec4(vein.mul(amt), vein.mul(0.1).add(0.5), vein.mul(0.12), smoothstep(0.4, 0.82, fbm3(q.mul(1.3).add(9.0))).mul(float(1).sub(vein)).mul(0.65)));
    });
    // ---- terrazzo: two scales of chips (one cell each, chips never reach the cell edge), each with a colour from a hash
    if (has(KIND.terrazzo)) If(is(KIND.terrazzo), () => {
      const layer = (sc, off) => {
        const g = q.mul(sc).add(off).toVar(), id = floor(g).toVar(), f = fract(g).sub(0.5).toVar(), hh = hash33(id).toVar(), hh2 = hash33(id.add(7.0)).toVar();
        const d = length(f.sub(hh.sub(0.5).mul(0.22))).add(n01(g.mul(3.1)).sub(0.5).mul(0.1)), rad = hh2.x.mul(0.16).add(0.1);
        return vec2(float(1).sub(smoothstep(rad.sub(0.02), rad.add(0.025), d)), hh2.y);
      };
      const a = layer(float(7.0), vec3(0)), b = layer(float(13.0), vec3(5.5)), m = max(a.x, b.x), c = mix(b.y, a.y, step(b.x, a.x));
      res.assign(vec4(clamp(m.mul(amt).mul(1.4), 0, 1), float(0.5), m.mul(-0.12), step(0.5, c).mul(clamp(m.mul(1.4), 0, 1))));
    });
    // ---- fine grain (rubber, matte plastic, anything with tooth)
    if (has(KIND.grain)) If(is(KIND.grain), () => {
      const h = n01(q.mul(60.0)).mul(0.6).add(n01(q.mul(23.0)).mul(0.4));
      res.assign(vec4(n01(q.mul(5.0)).mul(0.3).mul(amt), h, h.sub(0.5).mul(0.2), 0));
    });
    // ---- brushed metal: long streaks along the axis (fine across, slow along)
    if (has(KIND.brushed)) If(is(KIND.brushed), () => {
      const t = dot(q, axis).toVar(), u = q.sub(axis.mul(t)).toVar(), s = fbm2(u.mul(42.0).add(axis.mul(t).mul(1.6))), s2 = n01(u.mul(110.0).add(axis.mul(t).mul(3.0)));
      res.assign(vec4(smoothstep(0.35, 0.75, s).mul(amt).mul(0.5), s.mul(0.7).add(s2.mul(0.3)), s.sub(0.5).mul(0.55), fbm2(vec3(t.mul(0.6), u.x.mul(5.0), u.y.mul(5.0)))));
    });
    // ---- hammered metal: two scales of overlapping dimples
    if (has(KIND.hammered)) If(is(KIND.hammered), () => {
      const bowl = (sc, off) => { const g = q.mul(sc).add(off), id = floor(g), f = fract(g).sub(0.5), c = hash33(id).sub(0.5).mul(0.45); return pow(clamp(float(1).sub(length(f.sub(c)).mul(1.9)), 0, 1), 1.4); };
      const b1 = bowl(float(9.0), vec3(0)), b2 = bowl(float(15.0), vec3(3.3)), b = max(b1, b2.mul(0.8)).toVar();
      res.assign(vec4(b.mul(0.5).mul(amt), float(1).sub(b), b.mul(-0.15), n01(q.mul(2.0))));
    });
    // ---- patina: a crust of verdigris over the metal, coverage from `amount`; mask2 = how much of the surface is no longer metal
    if (has(KIND.patina)) If(is(KIND.patina), () => {
      const w = fbm2(q.mul(0.8).add(1.3)).sub(0.5), c = fbm4(q.mul(1.35).add(w.mul(1.2))).toVar(), th = mix(float(0.78), float(0.3), amt), mask = smoothstep(th.sub(0.05), th.add(0.12), c).toVar(), crust = fbm3(q.mul(9.0));
      res.assign(vec4(mask, mask.mul(crust.mul(0.6).add(0.4)).add(0.3), mask.mul(0.45), mask.mul(clamp(crust.mul(1.4).sub(0.2), 0, 1))));
    });
    // ---- weave (linen): plain weave on the plane the surface faces, thread tint and slubs
    if (has(KIND.weave)) If(is(KIND.weave), () => {
      const a = abs(nl), mx = step(a.y, a.x).mul(step(a.z, a.x)).toVar(), my = float(1).sub(mx).mul(step(a.z, a.y)).toVar(), mz = float(1).sub(mx).sub(my),
        uv = vec2(mx.mul(q.y).add(float(1).sub(mx).mul(q.x)), mz.mul(q.y).add(float(1).sub(mz).mul(q.z))).mul(36.0).toVar(), cell = floor(uv).toVar(), fr = fract(uv).toVar(),
        over = step(0.5, fract(cell.x.add(cell.y).mul(0.5))), sx = sin(fr.x.mul(PI)), sy = sin(fr.y.mul(PI)),
        h = mix(sy.mul(float(0.75).add(sx.mul(0.25))), sx.mul(float(0.75).add(sy.mul(0.25))), over),
        tint = hash13(vec3(mix(cell.y, cell.x, over), over, 3.0)), slub = n01(vec3(uv.x.mul(0.07), uv.y.mul(0.9), over.mul(5.0)));
      res.assign(vec4(clamp(tint.mul(0.6).add(slub.mul(0.6)).sub(0.3), 0, 1).mul(amt), h.mul(0.8).add(slub.mul(0.2)), h.sub(0.6).mul(0.25), smoothstep(0.5, 0.85, fbm2(q.mul(1.8))).mul(0.5)));
    });
    // ---- pile (velvet): crushed patches where the nap lies the other way, a fine flicker
    if (has(KIND.pile)) If(is(KIND.pile), () => {
      const m = fbm3(q.mul(2.4));
      res.assign(vec4(m.mul(amt), n01(q.mul(80.0)).mul(0.5).add(0.25), m.sub(0.5).mul(0.2), n01(q.mul(150.0)).mul(0.2)));
    });
    // ---- felt and wool: fibrous clumps and flecks
    if (has(KIND.felt)) If(is(KIND.felt), () => {
      const h = fbm2(q.mul(26.0)).mul(0.6).add(fbm2(q.mul(64.0)).mul(0.4));
      res.assign(vec4(smoothstep(0.4, 0.75, fbm2(q.mul(9.0).add(3.0))).mul(amt), h, h.sub(0.5).mul(0.1), n01(q.mul(90.0)).mul(0.3)));
    });
    /*
 * ---- boucle: looped yarn, a dense field of small round loops (two cell layers, ~4 mm and ~6 mm at scale 1), the yarn tube
 * round each loop, dark gaps between the loops (towards colour 2), a few loop tops lighter (colour 3); rough in the gaps, the grazing fuzz is the cloth class's sheen
 */
    if (has(KIND.boucle)) If(is(KIND.boucle), () => {
      /*
 * BAND-LIMITED. near = 1 while a small loop spans about 3 pixels or more, 0 once it is under about 2 (fp x 230 loop cells a pixel);
 * far, the loops become what they average to: the mean gap colour, a flat yarn height, and the slow clumps of the yarn (fz, ~4 cm, and a ~1.5 cm tuft layer faded by its own footprint)
 * as a soft colour and sheen variation, so the fabric keeps its tactile softness at distance instead of a pixel-noise speckle
 */
      const near = float(1).sub(smoothstep(0.35, 0.9, fp.mul(230.0))).toVar(), fz = fbm2(q.mul(26.0)).toVar();
      const tuft = n01(q.mul(65.0)).sub(0.5).mul(float(1).sub(smoothstep(0.3, 0.8, fp.mul(65.0)))).add(n01(q.mul(120.0).add(2.7)).sub(0.5).mul(float(1).sub(smoothstep(0.3, 0.8, fp.mul(120.0)))).mul(0.8)).toVar();
      /*
 * the NUBS. Boucle yarn bunches its loops into nubs about a centimetre across (a cell field at ~11 mm), each a soft dome
 * with a dark seam round it; at View 9's 3 m a nub spans 5 to 6 pixels, so it survives where the loops cannot: a pebbled height (the bump reads as a soft sheen on each dome top), the seams
 * towards the gap colour, the tops a little smoother. Faded by its own footprint (fp x 90 cells), about 0 on average so the far mean holds
 */
      /* nubs ~14 mm (cells at 70 a metre: 6 to 7 pixels at 3 m), the seam toward the gap colour 2.5 x and the dome 1.6 x deeper */
      /*
 * the nubs 1.5 x deeper and centred on 0 (r10-b: an uncentred sharper dome darkened the chair into blotches), and a second smaller nub layer (~9 mm,
 * 110 cells a metre: 4 to 5 pixels at 3 m) over them, each faded by its own footprint so neither shimmers further away
 */
      const nubA = float(1).sub(smoothstep(0.1, 0.55, mx_worley_noise_float(q.mul(70.0).add(1.3)))).sub(0.33).mul(float(1).sub(smoothstep(0.3, 0.8, fp.mul(70.0))));
      const nubB = float(1).sub(smoothstep(0.1, 0.55, mx_worley_noise_float(q.mul(110.0).add(5.9)))).sub(0.33).mul(float(1).sub(smoothstep(0.3, 0.8, fp.mul(110.0))));
      const nub = nubA.add(nubB.mul(0.6)).mul(1.5).toVar();
      const far = vec4(float(0.22).add(fz.sub(0.5).mul(0.35)).add(tuft.mul(0.45)).sub(nub.mul(1.0)).mul(amt), float(0.55).add(fz.sub(0.5).mul(0.2)).add(tuft.mul(0.5)).add(nub.mul(1.1)), fz.sub(0.5).mul(0.25).add(tuft.mul(0.3)).sub(nub.mul(0.45)), float(0.03));
      If(near.greaterThan(0.001), () => {
        const w1 = mx_worley_noise_float(q.mul(230.0)), w2 = mx_worley_noise_float(q.mul(150.0).add(4.1)), w = min(w1, w2.mul(1.15)).toVar();
        const loop = float(1).sub(smoothstep(0.12, 0.7, w)).toVar(), tube = smoothstep(0.22, 0.4, w1).mul(float(1).sub(smoothstep(0.45, 0.68, w1)));
        const nearV = vec4(float(1).sub(loop).mul(0.25).mul(amt).add(fz.sub(0.5).mul(0.15).mul(amt)).sub(nub.mul(0.75).mul(amt)), loop.mul(0.7).add(tube.mul(0.3)).mul(fz.mul(0.4).add(0.8)).mul(0.75).add(nub.mul(0.8)).add(0.12), float(0.5).sub(loop).mul(0.3).sub(nub.mul(0.3)), smoothstep(0.75, 1.0, loop).mul(n01(q.mul(40.0))).mul(0.25));
        res.assign(mix(far, nearV, near));
      }).Else(() => { res.assign(far); });
      res.assign(vec4(clamp(res.x, 0, 1), clamp(res.y, 0, 1), res.z, res.w));   /* the deeper nubs keep the mask and height inside 0..1 */
    });
    // ---- leather: pebbled grain from a cell field, creases, wear patches
    if (has(KIND.leather)) If(is(KIND.leather), () => {
      const w = mx_worley_noise_float(q.mul(52.0)), crease = smoothstep(0.35, 0.72, w), wr = float(1).sub(abs(mx_noise_float(q.mul(6.0)))).pow(2.0), worn = smoothstep(0.62, 0.8, fbm3(q.mul(1.4).add(2.0)));
      res.assign(vec4(crease.mul(0.55).mul(amt), float(1).sub(crease).mul(0.75).add(wr.mul(0.25).mul(-1.0)).add(0.25), crease.mul(0.22).sub(worn.mul(0.2)), worn.mul(amt)));
    });
    // ---- frosted glass: etched tooth in the roughness
    if (has(KIND.frost)) If(is(KIND.frost), () => {
      const f = fbm2(q.mul(60.0));
      res.assign(vec4(0, f.mul(0.5).add(0.25), f.sub(0.5).mul(0.7), 0));
    });
    // ---- old window glass: slow waves in the surface
    if (has(KIND.ripple)) If(is(KIND.ripple), () => {
      res.assign(vec4(0, fbm2(q.mul(2.2)), 0, 0));
    });
    // ---- orange peel (the surface under a coat)
    if (has(KIND.peel)) If(is(KIND.peel), () => {
      res.assign(vec4(0, fbm2(q.mul(80.0)).mul(0.6).add(n01(q.mul(35.0)).mul(0.4)), 0, 0));
    });
    return res;
  }).setLayout({ name, type: 'vec4', inputs: [{ name: 'p_', type: 'vec3' }, { name: 'nl', type: 'vec3' }, { name: 'kind', type: 'float' }, { name: 'scale', type: 'float' }, { name: 'amount', type: 'float' }, { name: 'axis_', type: 'vec3' }, { name: 'plank', type: 'float' }, { name: 'seed', type: 'float' }, { name: 'fp_', type: 'float' }] });

  /** the world normal of a surface whose height (metres) is h, from the screen-space derivatives (the same method the Age & Wear layer uses). fade 0..1 turns detail off when it falls below a pixel. */
  const bumpWorld = (h, Nw, Pw, fade) => {
    const dPx = dFdx(Pw).toVar(), dPy = dFdy(Pw).toVar(), dHx = dFdx(h), dHy = dFdy(h), r1 = cross(dPy, Nw), r2 = cross(Nw, dPx), det = dot(dPx, r1), grad = sign(det).mul(dHx.mul(r1).add(dHy.mul(r2)));
    return normalize(abs(det).mul(Nw).sub(grad.mul(fade)));
  };

  // ------------------------------------------------------------------ the dial block: twelve vec4 uniforms (the eleventh: this object's own age and care, against the scene's Age and Wear; the twelfth: its Weathering knobs) refreshed per object from mesh.userData.lensMat.buf (a Float32Array of 40)
  const DEFAULT_BUF = new Float32Array(N_DIALS * 4).fill(0.5); DEFAULT_BUF.fill(0, DIAL.wearAge[0] * 4);      // per-object Age and Wear: no shift unless an object asks
  /*
 * PER-INSTANCE DIALS: the same twelve dial vec4s, read from a table of preset rows (a uniformArray, PRESET_ROWS rows of N_DIALS vec4) by an attribute instead of onObjectUpdate, which the meshlet
 * pipeline cannot call (one draw for many objects). Two vec4 attributes ride on the geometry (instanced for an InstancedMesh, per vertex on a merged mesh: the pool carries vertex attributes of up to 4 floats):
 * lmInst = (row, seed offset, wear age, wear care)     lmWear = (age, oxidation, edge wear, dirt: added to the row's own)
 * Uniforms and attributes only: any number of rows and instances is ONE program, and a dial value changed in a row is a write into the table (no rebuild).
 */
  const INST_ATTR = 'lmInst', WEAR_ATTR = 'lmWear', PRESET_ROWS = 64;
  function instanceDialNodes(o = {}) {
    const rows = o.rows ?? PRESET_ROWS, init = () => new THREE.Vector4(0.5, 0.5, 0.5, 0.5), arr = Array.from({ length: rows * N_DIALS }, init);
    const table = TSL.uniformArray(arr, 'vec4'), inst = TSL.attribute(INST_ATTR, 'vec4'), wear = TSL.attribute(WEAR_ATTR, 'vec4');
    const base = inst.x.add(0.5).floor().toInt().mul(N_DIALS), nodes = [];
    for (let i = 0; i < N_DIALS; i++) {
      let n = table.element(base.add(i));
      if (i === DIAL.seed[0]) n = n.add(vec4(inst.y, 0, 0, 0));
      if (i === DIAL.wearAge[0]) n = vec4(inst.z, inst.w, 0, 0);
      if (i === DIAL.age[0]) n = n.add(wear);
      nodes.push(n);
    }
    const d = {}; for (const [k, [i, l]] of Object.entries(DIAL)) Object.defineProperty(d, k, { get: () => nodes[i][l], enumerable: true });
    d.nodes = nodes;
    /** write a preset's packed dials (packDials) into a row of the table */
    d.setRow = (row, buf) => { for (let i = 0; i < N_DIALS; i++) arr[row * N_DIALS + i].set(buf[i * 4], buf[i * 4 + 1], buf[i * 4 + 2], buf[i * 4 + 3]); };
    d.rows = rows; d.table = table; return d;
  }
  /** the attributes of `count` instances: fill(i) -> { row, seed, wearAge, wearCare, age, oxidation, edgeWear, dirt } (all optional). Instanced by default; { perVertex: true, vertexInstance: Uint32Array } for a merged mesh */
  function instanceAttributes(count, fill, o = {}) {
    const n = o.perVertex ? o.vertexInstance.length : count, a = new Float32Array(n * 4), w = new Float32Array(n * 4), BA = o.perVertex ? THREE.BufferAttribute : THREE.InstancedBufferAttribute;
    for (let v = 0; v < n; v++) {
      const q = fill(o.perVertex ? o.vertexInstance[v] : v) ?? {};
      a[v * 4] = q.row ?? 0; a[v * 4 + 1] = q.seed ?? 0; a[v * 4 + 2] = q.wearAge ?? 0; a[v * 4 + 3] = q.wearCare ?? 0;
      w[v * 4] = q.age ?? 0; w[v * 4 + 1] = q.oxidation ?? 0; w[v * 4 + 2] = q.edgeWear ?? 0; w[v * 4 + 3] = q.dirt ?? 0;
    }
    return { [INST_ATTR]: new BA(a, 4), [WEAR_ATTR]: new BA(w, 4) };
  }
  function dialNodes(opts = null) {
    if (opts?.perInstance) return instanceDialNodes(opts);
    const nodes = [];
    for (let i = 0; i < N_DIALS; i++) {
      const u = uniform(new THREE.Vector4(0.5, 0.5, 0.5, 0.5)).onObjectUpdate(({ object }, self) => { const lm = object?.userData?.lensMat; let b = lm?.buf ?? DEFAULT_BUF; if (!(b instanceof Float32Array)) { b = Float32Array.from(Object.values(b)); lm.buf = b; } self.value.set(b[i * 4], b[i * 4 + 1], b[i * 4 + 2], b[i * 4 + 3]); });
      nodes.push(u);
    }
    const d = {}; for (const [k, [i, l]] of Object.entries(DIAL)) Object.defineProperty(d, k, { get: () => nodes[i][l], enumerable: true });
    d.nodes = nodes; return d;
  }
  /** write the dials of a resolved material into a buffer (colours are linear) */
  function packDials(dials, buf = new Float32Array(N_DIALS * 4)) {
    for (const [name, [i, lanes]] of Object.entries(DIAL)) {
      const v = dials[name]; if (v === undefined || v === null) continue;
      if (lanes.length === 1) buf[i * 4 + 'xyzw'.indexOf(lanes)] = +v;
      else { const a = v.isColor ? [v.r, v.g, v.b] : v; for (let k = 0; k < 3; k++) buf[i * 4 + k] = +a[k]; }
    }
    return buf;
  }

  kit = { instanceAttributes, INST_ATTR, WEAR_ATTR, PRESET_ROWS, Fn, If, Loop, hash13, hash33, n01, fbm2, fbm3, fbm4, engine, bumpWorld, dialNodes, packDials, DEFAULT_BUF, uniform, cameraViewMatrix, positionLocal, positionWorld, normalLocal, normalWorld, modelScale, mix, vec3, vec4, float, normalize, clamp, smoothstep, min, max, length, abs, pow, step };
  KITS.set(TSL, kit); return kit;
}
