// building-materials.js: the five shared TSL materials every style, type and LOD renders through
// (masonry, roof, wood, glass, metal). Styles reach them only through per-facade records (see building-styles.js)
// and per-vertex kinds, so a new style never adds a shader. Patterns are picked with arithmetic masks, not branches.
// Methods only: derivative bump after Mikkelsen 2010; Worley rubble; interior mapping after van Dongen 2008.
import { REC_TEXELS, REC_PER_ROW } from './building-styles.js';
import { createInterior } from './interior-mapping.js';
import { wetSurface } from '../../materials/wet.js';

/* the Library's meshlet scan vouches for this one refusal: the positionNode on masonry, roof, wood and metal is heroHide, which only moves a whole building (a promoted hero's cell vertices), and r187 draws a merged cell as one identity instance: safe on clusters (speed/meshlet-hybrid.js CITY_CELL). */
export const MESHLET_VOUCH = ['positionNode'];
export function createMaterials({ THREE, TSL, wear, table, sky }) {
  const { Fn, attribute, float, int, ivec2, vec2, vec3, vec4, floor, fract, abs, min, max, clamp, saturate, mix,
    smoothstep, step, sqrt, dot, cross, normalize, sign, exp, pow, select, Loop, dFdx, dFdy, fwidth, positionView,
    normalViewGeometry, positionGeometry, positionWorld, cameraPosition, normalWorldGeometry, reflect, length, round, sin, cos, atan } = TSL;
  const W = wear, N = W.N, U = W.U;
  const interior = createInterior({ TSL, wear });
  // lamps[i], 32 vec4 slots, refreshed by district.js (nearest lamps to the camera) through setLamps():
  //  .xyz: P, m world, the lamp head; .w: intensity (new), 0..1, 0 = slot unused (y = -999); read by masonry and paving
  const lampData = new Array(32).fill(0).map(() => new THREE.Vector4(0, -999, 0, 0));
  const lamps = TSL.uniformArray(lampData, 'vec4');

  const eq = (x, k) => float(1).sub(step(0.5, abs(x.sub(k))));
  // a0, one per vertex (see the GB header in building.js and ATTRIBUTES.md):
  //  a0.x: uv.x (u), m along the surface (glass 0..1), written by recipes through GB, read by every material
  //  a0.y: uv.y (v), m up the surface (glass 0..1), as above
  //  a0.z: record (new), the facade's record-table row (+0.25 hero), written by createBuilding, read by reader() and heroHide()
  //  a0.w: kind (new), per-material packed code: each material below decodes its own (masonry/paving +100 indoor, wood +65536)
  /* the geometry carries a0 as three canonical attributes: uv (a0.xy), id (a0.z, the record row), kind (a0.w); */
  const a0 = vec4(vec2(attribute('uv', 'vec2')), float(attribute('id', 'float')), float(attribute('kind', 'float')));   /* explicit sizes. r187's meshlet pipeline fits heroHide (a positionNode) for its culling and gives every attribute but position and normal as vec4(0) there, so the plain join was vec4(vec4, vec4, vec4): 16 "Length of parameters exceeds... vec4()" warnings a town load. Same result on the normal path */
  const reader = () => {
    const ri = int(a0.z.add(0.5)).toVar();
    const x = ri.mod(int(REC_PER_ROW)).mul(int(REC_TEXELS)).toVar(), y = ri.div(int(REC_PER_ROW)).toVar();
    return k => table.load(ivec2(x.add(int(k)), y)).toVar();
  };
  // hero swap: a record flag (texel 15.y) collapses that building's merged geometry; hero vertices carry
  // record + 0.25 so they stay. Read in the vertex stage, so hidden geometry costs no fragments.
  const heroHide = () => {
    const ri = int(a0.z.add(0.5)), x = ri.mod(int(REC_PER_ROW)).mul(int(REC_TEXELS)), y = ri.div(int(REC_PER_ROW));
    const flag = table.load(ivec2(x.add(int(15)), y)).y;
    return select(flag.greaterThan(0.5).and(fract(a0.z).lessThan(0.1)), vec3(0, -1e5, 0), TSL.positionLocal);
  };
  const bump = Fn(([h]) => {
    const p = positionView, n = normalViewGeometry;
    const dpdx = dFdx(p), dpdy = dFdy(p), dhdx = dFdx(h), dhdy = dFdy(h);
    const r1 = cross(dpdy, n), r2 = cross(n, dpdx), det = dot(dpdx, r1);
    return normalize(abs(det).mul(n).sub(sign(det).mul(dhdx.mul(r1).add(dhdy.mul(r2)))));
  });
  // running-bond blocks: (edge distance m, id, id2, row parity)
  const blockCell = Fn(([p, size]) => {
    const row = floor(p.y.div(size.y));
    const q = vec2(p.x.add(fract(row.mul(0.5)).mul(size.x)), p.y);
    const cell = floor(q.div(size)), f = q.sub(cell.mul(size));
    const e = min(min(f.x, size.x.sub(f.x)), min(f.y, size.y.sub(f.y)));
    return vec4(e, W.hash12(cell.add(vec2(0.37, row.mul(1.31)))), W.hash12(cell.mul(1.7).add(11.3)), fract(row.mul(0.5)).mul(2));
  });
  // rubble: anisotropic Worley; F2 - F1 is the joint. (edge m, id, id2, f1)
  const stoneCell = Fn(([p]) => {
    const q = p.mul(vec2(1.75, 2.7)).toVar(), ip = floor(q).toVar(), fp = fract(q).toVar();
    const f1 = float(9).toVar(), f2 = float(9).toVar(), id = vec2(0).toVar();
    Loop(9, ({ i }) => {
      const o = vec2(float(i.mod(int(3))).sub(1), float(i.div(int(3))).sub(1)), c = ip.add(o);
      const r = o.add(W.hash22(c).mul(0.78).add(0.11)).sub(fp), d = dot(r, r);
      f2.assign(min(f2, max(f1, d))); id.assign(select(d.lessThan(f1), c, id)); f1.assign(min(f1, d));
    });
    return vec4(sqrt(f2).sub(sqrt(f1)).mul(0.19), W.hash12(id), W.hash12(id.add(5.17)), sqrt(f1));
  });
  // climate weights from the record: humid, arid, cold, coastal; snow lies where it is cold
  const snowOf = (cl, up, uv, s = U.snow) => s.mul(float(0.25).add(cl.z.mul(0.75))).mul(smoothstep(0.55, 0.9, up))
    .mul(smoothstep(0.25, 0.55, N(uv.mul(0.21)).g.add(s.mul(0.4)))).toVar();
  // per-instance slots (record texels 16 and 17, set by the host through building.instance()); the defaults change nothing.
  // tint multiplies the base colour by mix(1, tint, amount); wet and snow take the larger of the global knob and the building's own;
  // moss adds to the record's lichen amount on roofs. attention (17.w) is stored for the host and read by no shader.
  const inst = R => {
    const a = R(16), b = R(17);
    return { tint: c => c.mul(mix(vec3(1), a.xyz, a.w)), wet: max(U.wet, b.x).toVar(), snow: max(U.snow, b.y).toVar(), moss: b.z };
  };
  const SNOW = vec3(0.92, 0.94, 0.97);

  // ---- MASONRY ---------------------------------------------------------------------------------------------------
  const masonry = new THREE.MeshStandardNodeMaterial();
  {
    const R = reader(), I = inst(R);
    const t0 = R(0), t1 = R(1), t2 = R(2), t3 = R(3), t4 = R(4), t5 = R(5), t6 = R(6), t7 = R(7), t8 = R(8), t9 = R(9), t10 = R(10), t11 = R(11), cl = R(12), t13 = R(13), t14 = R(14), t15 = R(15);
    const inS = step(99.5, a0.w), kind = a0.w.sub(inS.mul(100)).toVar(), u = a0.x, v = a0.y; /* kind + 100: a walk-in interior surface */
    const uv = vec2(u, v).toVar();
    const age = W.ageOf(t7.w).toVar();
    const hy = positionGeometry.y.sub(t11.x).toVar();
    const upN = normalWorldGeometry.y.toVar();
    const kWall = eq(kind, 0).add(eq(kind, 1)), kPaint = eq(kind, 1), kTrim = eq(kind, 2).add(eq(kind, 7)), kSold = eq(kind, 3);
    const kChim = eq(kind, 4), kShell = eq(kind, 5), kInt = eq(kind, 6), kBase = eq(kind, 7);
    const fw = fwidth(u).add(fwidth(v)).toVar();

    // bay layout and storeys (ground storey may differ)
    const bayW = t0.x, mg = t0.y, nB = t0.z, st = t0.w, sH = t1.x, wW = t1.y, wH = t1.z, sill = t1.w;
    const dB = t2.x, dW = t2.y, dH = t2.z, pl = t2.w, gH = t13.x, fL = t13.z;
    const lu = u.sub(mg);
    const inB = step(0, lu).mul(step(lu, nB.mul(bayW))).mul(step(0.5, nB)).toVar();
    const bi = clamp(floor(lu.div(bayW)), 0, max(nB.sub(1), 0)).toVar();
    const cx = lu.sub(bi.add(0.5).mul(bayW)).toVar();
    const vs = v.sub(pl);
    const si = clamp(select(vs.lessThan(gH), float(0), floor(vs.sub(gH).div(sH)).add(1)), 0, max(st.sub(1), 0)).toVar();
    const fl = pl.add(select(si.lessThan(0.5), float(0), gH.add(si.sub(1).mul(sH)))).toVar();
    const isDoor = eq(si, 0).mul(eq(bi, dB)).toVar();
    const ow = mix(mix(wW, bayW.sub(0.02), eq(t14.w, 8)), dW, isDoor).toVar(), oy0 = mix(fl.add(sill), pl, isDoor).toVar(), oy1 = mix(fl.add(sill).add(wH), pl.add(dH), isDoor).toVar();

    // which wall build: the upper storeys may differ; Japanese post frames put boards below the ground sill
    const upperK = t13.y, frameSt = t13.w;
    const wk0 = select(upperK.greaterThan(-0.5).and(vs.greaterThan(gH)), upperK, t8.w);
    const dado = eq(frameSt, 1).mul(eq(wk0, 5)).mul(step(v, pl.add(sill).min(pl.add(gH)))).mul(kWall);
    // machine surfaces (ships, hangars, tanks): vertex kinds 8..11 force ribbed metal, panels, concrete or composite
    // whatever the facade's wall; the kind's fraction is heat scorch from engines (0..1)
    const kTile = eq(kind, 14), kPnt = eq(kind, 15), kPat = kTile.add(kPnt).toVar(), patV = fract(kind.add(0.5)).sub(0.5).mul(10).round().toVar(); /* 14.x glazed tile, 15.x paint; .x = pattern */
    const kHull = step(7.5, kind).toVar(), scorch = fract(kind).mul(2.2).mul(kHull).mul(float(1).sub(kPat)).toVar();
    const wkF = select(eq(kind, 8).greaterThan(0.5), float(8), select(eq(kind, 9).greaterThan(0.5), float(9), select(eq(kind, 10).greaterThan(0.5), float(7), select(eq(kind, 12).add(kPat).greaterThan(0.5), float(11), select(eq(kind, 13).greaterThan(0.5), float(2), float(10))))));
    const wk = mix(mix(wk0, float(4), dado), wkF, kHull).toVar();
    const isW = kWall.add(kChim).add(kHull).min(1);
    const rub = eq(wk, 0).mul(isW), brk = eq(wk, 1).mul(isW).add(kSold), ash = eq(wk, 2).mul(isW), clap = eq(wk, 3).mul(isW);
    const vbd = eq(wk, 4).mul(isW), tfr = eq(wk, 5).mul(isW), earth = eq(wk, 6).mul(isW), conc = eq(wk, 7).mul(isW);
    const timberWall = clap.add(vbd).toVar();
    // sheet walls: corrugated metal (vertical sheets, laps), riveted panels, large white composite panels
    const rib = eq(wk, 8).mul(isW), pan = eq(wk, 9).mul(isW), cmp = eq(wk, 10).mul(isW), sheet = rib.add(pan).add(cmp).toVar();
    // dressed stone (12): marble, limestone or sandstone drums and blocks with no visible joints, faint veining
    const kDressed = eq(kind, 12).add(eq(kind, 13)).add(kPat).toVar(), smoothSt = eq(wk, 11).mul(isW); /* 13: ashlar blocks in the same stone */
    const pSize = mix(vec2(1.2, 0.6), vec2(2.4, 1.2), cmp).toVar();
    const pCell = floor(uv.div(pSize)).toVar(), pF = uv.sub(pCell.mul(pSize)).toVar();
    const pE = min(min(pF.x, pSize.x.sub(pF.x)), min(pF.y, pSize.y.sub(pF.y)));
    const fuS = fract(u.div(1.2)), fvS = fract(v.div(3.0));
    const eRib = min(min(fuS, float(1).sub(fuS)).mul(1.2), min(fvS, float(1).sub(fvS)).mul(3.0));
    const boltD = length(min(pF, pSize.sub(pF)).sub(0.07));
    const bolt = smoothstep(0.02, 0.011, boltD).mul(pan.add(cmp.mul(0.6))).toVar();

    const size = mix(mix(mix(mix(vec2(0.62, 0.31), vec2(0.225, 0.075), brk), vec2(0.40, 0.12), earth), vec2(0.5, 0.26), kTrim), vec2(0.30, 0.16), tfr).toVar();
    const pb = select(kSold.greaterThan(0.5), vec2(v, u), uv);
    const bc = blockCell(pb, select(kSold.greaterThan(0.5), vec2(0.075, 0.225), size)).toVar();
    const sc = stoneCell(uv).toVar();
    const fvC = fract(v.div(0.16)), fuB = fract(u.div(0.18)), fvK = fract(v.div(0.15));
    const eClap = min(fvC, float(1).sub(fvC)).mul(0.16), eBoard = min(fuB, float(1).sub(fuB)).mul(0.18);
    const tie = length(fract(uv.div(vec2(0.6, 0.45))).sub(0.5).mul(vec2(0.6, 0.45)));
    const eConc = min(min(fvK, float(1).sub(fvK)).mul(0.15).add(0.004), tie.sub(0.01).max(0).add(0.0));
    const blockish = float(1).sub(rub).sub(timberWall).sub(conc).sub(sheet).sub(smoothSt).max(0);
    const edge = rub.mul(sc.x).add(blockish.mul(bc.x)).add(clap.mul(eClap)).add(vbd.mul(eBoard)).add(conc.mul(eConc)).add(rib.mul(eRib)).add(pan.add(cmp).mul(pE)).add(smoothSt.mul(1.0)).toVar();
    const idB = W.hash12(vec2(floor(v.div(0.16)).add(clap.mul(17.0)), floor(u.div(0.18)).mul(vbd)));
    const id = rub.mul(sc.y).add(blockish.mul(bc.y)).add(timberWall.mul(idB)).add(conc.mul(N(uv.mul(0.4)).r)).add(sheet.mul(W.hash12(pCell.add(mix(vec2(0), vec2(floor(u.div(1.2)), floor(v.div(3.0))).sub(pCell), rib)).add(3.3)))).toVar();
    const id2 = mix(bc.z, sc.z, rub).toVar();
    const mortarW = rub.mul(0.02).add(brk.mul(0.009)).add(ash.mul(0.006)).add(earth.mul(0.012)).add(kTrim.mul(0.006)).add(tfr.mul(0.008))
      .add(clap.mul(0.006)).add(vbd.mul(0.005)).add(conc.mul(0.0025)).add(rib.mul(0.004)).add(pan.mul(0.006)).add(cmp.mul(0.009)).max(0.002).toVar();
    const detail = smoothstep(mortarW.mul(8), mortarW.mul(1.5), fw).toVar();
    const mortar = smoothstep(mortarW, mortarW.mul(0.35), edge).mul(detail).toVar();
    const baseCol0 = mix(mix(mix(t10.rgb, t8.rgb, kTrim.min(1)), t14.rgb, timberWall), t8.rgb.mul(float(0.94).add(N(uv.mul(0.07)).g.mul(0.12))), kDressed);
    let patC;
    // ---- glazed tile (14) and painted polychromy (15), pattern by the kind's tenth: tiles 0 girih stars, 1 fish scales,
    //      2 chevrons, 3 Iznik blue-and-white; paint 0 Greek meander bands, 1 Egyptian registers, 2 Chinese caihua, 3 pietra dura
    {
      const cR = vec3(0.62, 0.10, 0.08), cB = vec3(0.07, 0.16, 0.48), cT = vec3(0.07, 0.50, 0.55), cG = vec3(0.12, 0.40, 0.22), cAu = vec3(0.80, 0.62, 0.22), cW = vec3(0.92, 0.91, 0.86), cK = vec3(0.05);
      const nz = N(uv.mul(0.9)).g;
      // girih: an eight-pointed star in each 0.6 m cell, outlined in white, on turquoise, a gold boss
      const gq = fract(uv.div(0.6)).sub(0.5).toVar(), gr = length(gq), ga = atan(gq.y, gq.x), sR = float(0.33).mul(float(0.78).add(cos(ga.mul(8)).mul(0.22)));
      const gStar = step(gr, sR), gLine = smoothstep(0.035, 0.0, abs(gr.sub(sR))).max(smoothstep(0.03, 0.0, min(abs(gq.x).sub(0.5).abs(), abs(gq.y).sub(0.5).abs())));
      const girih = mix(mix(mix(cT, cB, gStar), cAu, step(gr, 0.08)), cW, gLine.min(1));
      // fish scales: offset rows of arcs, each scale shaded to its rim, alternate rows two colours
      const fq = uv.div(vec2(0.42, 0.3)).toVar(), fRow = floor(fq.y), fx = fract(fq.x.add(fRow.mul(0.5))).sub(0.5), fy = fract(fq.y), fd = length(vec2(fx, fy.sub(1.0)).mul(vec2(1, 0.8)));
      const scales = mix(mix(cG, cAu, step(0.5, fract(fRow.mul(0.5)))), cW.mul(0.85), smoothstep(0.42, 0.5, fd));
      // chevrons: zig-zag stripes in four colours
      const zc = fract(uv.y.div(0.55).add(abs(fract(uv.x.div(0.9)).sub(0.5)).mul(1.4))), zi = floor(uv.y.div(0.55).add(abs(fract(uv.x.div(0.9)).sub(0.5)).mul(1.4))).mod(4);
      const chev = mix(mix(cR, cG, eq(zi, 1)), mix(cW, cAu, eq(zi, 3)), step(1.5, zi)).mul(float(0.9).add(smoothstep(0.0, 0.12, zc).mul(0.1)));
      // Iznik: cobalt sprays and turquoise leaves on white, red dots
      const iq = fract(uv.div(0.3)).sub(0.5).toVar(), ir = length(iq), ia = atan(iq.y, iq.x), petal = step(ir, float(0.2).mul(float(0.55).add(abs(cos(ia.mul(3))).mul(0.45))));
      const ring = smoothstep(0.018, 0.0, abs(ir.sub(0.27))), corner = step(length(abs(iq).sub(0.5)), 0.09), grout = smoothstep(0.02, 0.0, min(abs(iq.x).sub(0.5).abs(), abs(iq.y).sub(0.5).abs()));
      const iznik = mix(mix(mix(mix(cW, cB, petal), cT, ring), cR, corner), vec3(0.7, 0.7, 0.68), grout);
      // Greek: cream with a red band and a blue meander band every 1.4 m
      const gv = fract(uv.y.div(1.4)), mq = fract(uv.mul(2.4)), meander = step(0.5, mq.x).mul(step(0.5, mq.y)).add(step(mq.x, 0.5).mul(step(mq.y, 0.5)));
      const greek = mix(mix(vec3(0.88, 0.84, 0.74), cR, step(0.72, gv).mul(step(gv, 0.8))), mix(cB, cAu, meander), step(0.84, gv).mul(step(gv, 0.98)));
      // Egyptian: ochre registers between blue and red bands, rows of little coloured glyphs
      const ev = fract(uv.y.div(1.6)), ec = floor(uv.div(vec2(0.32, 0.4))), eh = W.hash12(ec), ef = fract(uv.div(vec2(0.32, 0.4)));
      const glyph = step(0.62, eh).mul(step(abs(ef.x.sub(0.5)), eh.mul(0.3).add(0.1))).mul(step(abs(ef.y.sub(0.5)), float(0.3)));
      const egypt = mix(mix(vec3(0.80, 0.62, 0.36), mix(mix(cB, cR, step(0.5, eh)), mix(cG, cK, step(0.8, eh)), step(0.6, fract(eh.mul(7.0)))).mul(0.8).add(vec3(0.16, 0.12, 0.07)), glyph.mul(step(0.08, ev)).mul(step(ev, 0.86))), mix(cB, cR, step(0.95, ev)), step(0.86, ev).add(step(ev, 0.08)).min(1));
      // Chinese caihua: blue and green panels along the beam, white outline ribbons, gold dots
      const cu2 = fract(uv.x.div(0.9)), cpan = step(0.5, fract(floor(uv.x.div(0.9)).mul(0.5)));
      const chinese = mix(mix(mix(vec3(0.10, 0.32, 0.36), vec3(0.08, 0.16, 0.42), cpan), cW, smoothstep(0.03, 0.0, abs(cu2.sub(0.06))).add(smoothstep(0.03, 0.0, abs(cu2.sub(0.94)))).min(1)), cAu, step(length(vec2(cu2.sub(0.5), fract(uv.y.div(0.6)).sub(0.5))), 0.07));
      // pietra dura: white marble with thin inlaid vines, red and green, black outlines
      const vine = abs(sin(uv.x.mul(3.2).add(sin(uv.y.mul(2.1)).mul(2.0)))).sub(abs(sin(uv.y.mul(2.6))).mul(0.3));
      const dura = mix(mix(vec3(0.93, 0.92, 0.89), cK.add(0.08), smoothstep(0.06, 0.03, abs(vine.sub(0.5)))), mix(cR, cG, step(0.5, nz)), smoothstep(0.03, 0.0, abs(vine.sub(0.5))).mul(step(0.55, nz.add(0.3))));
      const tileC = mix(mix(girih, scales, eq(patV, 1)), mix(chev, iznik, eq(patV, 3)), step(1.5, patV));
      // rock (15.4): sandstone strata from the stone colour, iron-oxide streaks running down, darker crevice bands
      const sv2 = uv.y.div(2.7).add(N(uv.mul(vec2(0.02, 0.06))).r.mul(1.4)), band = fract(sv2), strat = float(0.86).add(sin(sv2.mul(6.283)).mul(0.07)).add(N(vec2(uv.x.mul(0.05), sv2.mul(0.7))).g.mul(0.14));
      const streak = N(vec2(uv.x.mul(0.11), uv.y.mul(0.012))).b, varnish = smoothstep(0.6, 0.85, streak).mul(0.28);
      const rockC = t8.rgb.mul(strat).mul(float(1).sub(smoothstep(0.88, 0.97, band).mul(0.2))).mul(float(1).sub(varnish)).add(vec3(0.05, 0.02, 0.0).mul(varnish));
      const paintC = mix(mix(mix(greek, egypt, eq(patV, 1)), mix(chinese, dura, eq(patV, 3)), step(1.5, patV)), rockC, eq(patV, 4));
      patC = mix(paintC, tileC, kTile).mul(float(0.92).add(nz.mul(0.16)));
    }
    const baseCol = mix(baseCol0, patC, kPat).toVar();
    const varAmt = rub.mul(0.22).add(brk.mul(0.32)).add(ash.mul(0.18)).add(earth.mul(0.2)).add(kTrim.mul(0.12)).add(timberWall.mul(0.24)).add(conc.mul(0.1)).add(tfr.mul(0.15)).add(rib.mul(0.08)).add(pan.mul(0.16)).add(cmp.mul(0.06));
    const unit = baseCol.mul(float(1).add(id.sub(0.5).mul(varAmt).mul(detail.mul(0.7).add(0.3)))).mul(mix(vec3(1), vec3(1.06, 0.97, 0.86), id2.mul(0.6).mul(float(1).sub(timberWall))));
    const burnt = smoothstep(0.88, 0.95, id2).mul(brk).mul(detail);
    const grain = N(uv.mul(vec2(1.9, 1.9)).add(timberWall.mul(vec2(0, 0)))).b.sub(0.5).mul(0.16);
    const woodGrain = N(vec2(u.mul(mix(1.0, 30.0, clap)), v.mul(mix(30.0, 1.0, clap)))).b.sub(0.5).mul(0.25).mul(timberWall);
    const mortarC = mix(mix(vec3(0.60, 0.57, 0.51), baseCol.mul(0.25), timberWall.add(conc.mul(0.6)).min(1)), baseCol.mul(0.4), sheet);
    const mColNear = mix(unit.mul(float(1).sub(burnt.mul(0.45))).add(grain.add(woodGrain).mul(baseCol)), mortarC, mortar);
    // far away a wall is the average of its units and joints, not a moiré of them
    const unitFade = smoothstep(size.y.mul(0.9), size.y.mul(0.22), fw).max(rub.mul(smoothstep(0.25, 0.06, fw))).min(1).toVar();
    const mAvg = mix(baseCol, mortarC, mortarW.mul(1.2).div(size.y).min(0.18).mul(float(1).sub(timberWall)));
    const mCol = mix(mAvg, mColNear, unitFade).toVar();
    let height = smoothstep(0.0, mortarW.mul(2.5), edge).mul(mix(0.008, 0.02, rub)).add(sqrt(saturate(float(1).sub(sc.w))).mul(0.012).mul(rub))
      .add(clap.mul(fvC.mul(0.014))).add(N(uv.mul(3.1)).b.mul(0.003)).toVar();
    // corrugation (faded out before it aliases), panel bevels, bolt heads
    height = height.add(rib.mul(TSL.sin(u.mul(6.2832 / 0.076)).mul(0.006)).mul(smoothstep(0.03, 0.006, fw)))
      .add(pan.add(cmp).mul(smoothstep(0.0, mix(0.02, 0.04, cmp), pE).mul(0.006))).add(bolt.mul(0.004));

    // render / paint over the build; a timber frame's infill is always rendered; boards may be painted
    // machine sheet (ships, tanks, hangars) is always painted; a pack's own sheet walls follow its render cover
    const rc = mix(t9.x, t9.y, kTrim.add(kSold).min(1)).mul(t11.z).max(tfr).max(kHull.mul(float(1).sub(eq(kind, 10)).sub(kDressed).max(0)).mul(0.92)).mul(float(1).sub(kDressed));
    const nC = N(uv.mul(0.05)).g.mul(0.65).add(N(uv.mul(0.31)).r.mul(0.35)).add(exp(hy.mul(-0.7)).mul(0.12));
    const cover0 = smoothstep(nC.sub(0.025), nC.add(0.025), rc.mul(1.04).sub(0.02)).mul(float(1).sub(dado)).toVar();
    const lossAge = age.mul(float(1).add(cl.z.mul(0.5)).add(cl.w.mul(0.3))).mul(float(1.5).sub(t15.x)).min(1);
    const loss = W.renderLoss(uv, hy, float(0), lossAge).mul(float(1).sub(kTrim.mul(0.5))).mul(float(1).sub(sheet.mul(0.6))).toVar();
    const cover = cover0.mul(float(1).sub(loss)).toVar();
    const rim = W.lossRim(uv, hy, float(0), lossAge).mul(cover0).mul(float(1).sub(timberWall)).toVar();
    const blotch = N(uv.mul(0.11)).g.sub(0.5).mul(0.14).add(N(uv.mul(0.6)).r.sub(0.5).mul(0.07));
    const fadeAge = age.mul(float(1).add(cl.y.mul(0.8))).min(1);
    const paint = W.fadePaint(t3.rgb, uv, fadeAge).mul(float(1).add(blotch)).toVar();
    const hR = float(0.022).add(N(uv.mul(2.3)).b.mul(0.004)).add(N(uv.mul(0.7)).r.mul(0.006)).add(rim.mul(0.006))
      .add(timberWall.mul(clap.mul(fvC.mul(0.014)))).add(earth.mul(N(uv.mul(0.9)).g.mul(0.012)));
    let col = mix(mCol, paint, cover).toVar();
    // each building its own tone; large stains and tidemarks that survive at any distance
    const bTint = W.hash12(vec2(t3.w.mul(97.0), 1.3));
    col = col.mul(float(0.9).add(bTint.mul(0.2))).mul(mix(vec3(1), vec3(1.04, 0.99, 0.93), W.hash12(vec2(t3.w.mul(53.0), 7.1))));
    const macro = N(uv.mul(vec2(0.018, 0.03))).r.mul(0.6).add(N(uv.mul(vec2(0.05, 0.012))).g.mul(0.4));
    col = col.mul(float(1).sub(smoothstep(0.45, 0.85, macro).mul(age).mul(0.32)));
    col = mix(col, col.mul(0.72), rim.mul(0.8));
    height = mix(height, hR.mul(float(1).sub(sheet)).add(height.mul(sheet)), cover);
    // machine wear: panels fade unevenly, rust runs from bolts and laps, bare sheet goes from zinc grey to rust,
    // engines scorch the hull with a heat tint ringing the black
    col = col.mul(float(1).add(id.sub(0.5).mul(0.16).mul(pan.add(cmp)).mul(cover)));
    const vein = smoothstep(0.035, 0.0, abs(N(uv.mul(vec2(0.35, 0.12))).r.add(N(uv.mul(1.3)).b.mul(0.25)).sub(0.55)));
    col = col.mul(float(1).sub(vein.mul(0.12).mul(smoothSt)));
    const boltX = min(pF.x, pSize.x.sub(pF.x)).sub(0.07), boltDn = pSize.y.sub(0.07).sub(pF.y);
    const lapX = fract(u.div(0.38)).sub(0.5).mul(0.38), lapDn = fvS.mul(-3.0).add(3.0).sub(0.02);
    const rustS = max(W.streak(boltX, boltDn, float(0.01), float(0.35), pCell.x.add(pCell.y.mul(7.0)), age).mul(pan.add(cmp.mul(0.5))),
      W.streak(lapX, lapDn, float(0.02), float(0.6), floor(u.div(0.38)), age).mul(rib).mul(0.7)).mul(float(1.6).sub(t15.x)).toVar();
    const rustC = vec3(0.42, 0.22, 0.10).mul(float(0.8).add(N(uv.mul(1.3)).b.mul(0.4)));
    const bareRust = smoothstep(float(0.9).sub(age.mul(0.18)), float(0.98).sub(age.mul(0.15)), N(uv.mul(0.35)).g.add(N(uv.mul(1.7)).b.mul(0.3))).mul(rib.add(pan)).mul(float(1).sub(cover));
    col = mix(col, rustC, rustS.mul(0.6).add(bareRust.mul(0.55)).min(1));
    col = mix(col, col.mul(0.55), bolt.mul(0.6));
    const scN = saturate(scorch.mul(float(0.6).add(N(uv.mul(0.5)).r.mul(0.8))));
    col = mix(col, mix(vec3(0.42, 0.26, 0.12), vec3(0.16, 0.18, 0.34), N(uv.mul(0.9)).g), smoothstep(0.15, 0.5, scN).mul(0.6));
    col = mix(col, vec3(0.03, 0.028, 0.026), smoothstep(0.45, 1.0, scN));

    // timber frame members over the infill: posts at bay edges and corners, rails at floors, sills and lintels,
    // braces in the side panels for half-timbering
    const mw = mix(0.2, 0.13, eq(frameSt, 1)).toVar();
    const dPost = abs(lu.sub(round(lu.div(bayW)).mul(bayW))).mul(step(-0.05, lu)).add(step(lu, -0.05).mul(9.0)).add(step(nB.mul(bayW).add(0.05), lu).mul(9.0));
    const corner = min(u, fL.sub(u));
    const sidePost = abs(abs(cx).sub(ow.mul(0.5)).sub(mw.mul(0.5))).add(step(v, oy0.sub(0.01)).mul(9.0)).add(step(oy1.add(0.01), v).mul(9.0)).add(float(1).sub(inB).mul(9.0));
    const dFloor = abs(v.sub(fl)).min(abs(v.sub(fl.add(select(si.lessThan(0.5), gH, sH)))));
    const dRail = min(abs(v.sub(oy0).add(mw.mul(0.5))), abs(v.sub(oy1).sub(mw.mul(0.5)))).add(isDoor.mul(9.0));
    const dTopPl = abs(v.sub(t9.z).add(mw.mul(0.5)));
    const panelW = bayW.mul(0.5).sub(ow.mul(0.5)).sub(mw).max(0.2);
    const rel = abs(cx).sub(ow.mul(0.5)).sub(mw).div(panelW);
    const ry = v.sub(fl).div(select(si.lessThan(0.5), gH, sH));
    const brace = abs(rel.sub(ry)).mul(panelW).add(step(rel, 0).mul(9.0)).add(step(1, rel).mul(9.0)).add(float(1).sub(inB).mul(9.0)).add(eq(frameSt, 1).mul(9.0));
    const relM = select(u.lessThan(mg), u.div(mg), fL.sub(u).div(mg));
    const braceM = abs(relM.sub(ry)).mul(mg).add(float(1).sub(step(lu, 0).max(step(nB.mul(bayW), lu)))).mul(1).add(eq(frameSt, 1).mul(9.0));
    const dMem = min(min(min(dPost, corner.sub(mw.mul(0.5)).max(0)), min(sidePost, dFloor)), min(min(dRail, dTopPl), min(brace, braceM.mul(0.8))));
    const member = smoothstep(mw.mul(0.5).add(0.006), mw.mul(0.5), dMem).mul(eq(wk0, 5)).mul(isW).mul(float(1).sub(dado)).toVar();
    const timberC = t14.rgb.mul(float(0.85).add(N(vec2(u.mul(0.7), v.mul(8.0))).b.mul(0.3))).mul(float(1).sub(age.mul(0.25)));
    col = mix(col, timberC, member);
    height = mix(height, float(0.045).add(N(uv.mul(vec2(2.0, 12.0))).b.mul(0.004)), member);

    // rain streaks under sills and from the eaves; mould in humid places
    const kS = select(vs.lessThan(sill), float(0), select(vs.lessThan(gH.add(sill)), float(1), floor(vs.sub(gH).sub(sill).div(sH)).add(2))).toVar();
    const sillAt = pl.add(select(kS.lessThan(0.5), sill, gH.add(kS.sub(1).mul(sH)).add(sill)));
    const dSill = sillAt.sub(v).toVar();
    const hasWin = step(kS, st.sub(0.5)).mul(float(1).sub(eq(kS, 0).mul(eq(bi, dB)))).mul(inB);
    const strkS = W.streak(cx, dSill.sub(0.02), wW.mul(0.5), float(1.4), bi.mul(3.7).add(kS), age).mul(hasWin);
    const dTop = t9.z.sub(v).toVar();
    const xT = fract(u.div(1.15).add(N(vec2(u.mul(0.05), 0.5)).r)).sub(0.5).mul(1.15);
    const strkT = W.streak(xT, dTop.sub(0.05), float(0.28), float(0.9), floor(u.div(1.15)), age).mul(step(0, dTop)).mul(0.65);
    const strk = max(strkS, strkT).mul(kWall.add(kHull.mul(0.5)).min(1)).mul(float(1).add(cl.x.mul(0.7))).toVar();
    const dx = abs(abs(cx).sub(ow.mul(0.5))), dy = min(abs(v.sub(oy0)), abs(v.sub(oy1)));
    const stress = exp(dx.add(dy).mul(-2.2)).mul(inB);
    const crk = W.crack(uv, stress, age.mul(float(1).add(cl.y))).mul(cover).mul(detail).mul(float(1).sub(timberWall)).toVar();
    const dmp0 = W.damp(uv, hy, age.mul(float(1).add(cl.x.mul(0.6)).sub(cl.y.mul(0.5)).max(0))).toVar();
    const dmp = vec2(dmp0.x, dmp0.y.mul(float(1).add(cl.w.mul(2.0)))).toVar();
    const grm = W.grime(uv, hy, t9.z, age.mul(float(1.5).sub(t15.x))).toVar();
    col = W.applyWall(col, grm, dmp, strk, crk);
    col = mix(col, col.mul(vec3(0.75, 0.86, 0.72)), strk.mul(cl.x).mul(0.6)); /* mould greens the streaks */
    const sand = smoothstep(cl.y.mul(0.45).add(0.02).add(kHull.mul(0.3)), float(0), hy.add(N(uv.mul(0.4)).r.mul(0.25)).sub(0.1)).mul(cl.y).mul(kWall.add(kBase).add(kHull).min(1));
    col = mix(col, vec3(0.72, 0.62, 0.47), sand.mul(0.85));
    const salt = smoothstep(0.62, 0.8, N(uv.mul(0.17)).g).mul(cl.w).mul(age).mul(exp(hy.mul(-0.5)));
    col = mix(col, vec3(0.88, 0.88, 0.85), salt.mul(0.5));
    height = height.sub(crk.mul(0.004));

    // painted openings for the mid and far LOD
    const inO = inB.mul(step(abs(cx), ow.mul(0.5))).mul(step(oy0, v)).mul(step(v, oy1)).mul(kPaint).toVar();
    const sw = t4.w;
    const inSh = inB.mul(float(1).sub(isDoor)).mul(step(ow.mul(0.5), abs(cx))).mul(step(abs(cx), ow.mul(0.5).add(sw)))
      .mul(step(oy0, v)).mul(step(v, oy1)).mul(step(0.01, sw)).mul(kPaint).mul(step(0.5, W.hash12(vec2(bi, si.add(3.1))).add(0.25))).toVar();
    const frameE = min(min(abs(cx).sub(ow.mul(0.5)).abs(), v.sub(oy0)), oy1.sub(v));
    const glassC = mix(vec3(0.035, 0.04, 0.05), sky.horizon.mul(0.35), smoothstep(oy0, oy1, v).mul(0.6));
    const shoji = eq(t14.w, 2).add(eq(t14.w, 3)).min(1);
    const oCol = select(isDoor.greaterThan(0.5), W.fadePaint(t4.rgb, uv, age).mul(0.8),
      select(frameE.lessThan(0.05), t5.rgb.mul(0.85), mix(glassC, vec3(0.62, 0.58, 0.5), shoji)));
    const Nw = normalWorldGeometry, Uw = vec3(Nw.z.negate(), 0, Nw.x);
    const sN = dot(sky.sunDir, Nw).max(0.02), sU = dot(sky.sunDir, Uw), sY = sky.sunDir.y;
    const Vw = normalize(cameraPosition.sub(positionWorld)), vN = dot(Vw, Nw).max(0.05), vU = dot(Vw, Uw), vY = Vw.y;
    const dR = float(0.22), xl = cx.add(ow.mul(0.5));
    const xs = xl.add(dR.mul(sU).div(sN)), ys = v.add(dR.mul(sY).div(sN));
    const inShadow = step(ow, xs).add(step(xs, 0)).add(step(oy1, ys)).min(1).max(step(dot(sky.sunDir, Nw), 0.0));
    const revX = dR.mul(vU).div(vN), revY = dR.mul(vY).div(vN);
    const jamb = select(revX.greaterThan(0), step(xl, revX), step(ow.sub(revX.negate()), xl));
    const head = step(oy1.sub(revY.negate().max(0)), v).mul(step(revY, 0)), seat = step(v, oy0.add(revY.max(0))).mul(step(0, revY));
    const revealLit = select(revX.greaterThan(0), step(0, sU), step(sU, 0)).mul(step(0.0, dot(sky.sunDir, Nw)));
    const revealC = mix(col.mul(0.38), col.mul(0.85), revealLit.mul(float(1).sub(head)));
    const fresnelO = pow(float(1).sub(vN), 3).mul(0.6).add(0.08);
    const glassD = mix(oCol, mix(oCol, sky.horizon.mul(0.6), fresnelO), float(1).sub(isDoor)).mul(float(1).sub(inShadow.mul(0.55)));
    const openingC = mix(glassD, revealC, jamb.add(head).add(seat).min(1).mul(float(1).sub(isDoor.mul(0.5))));
    col = mix(col, openingC, inO);
    const belowSill = inB.mul(float(1).sub(isDoor)).mul(step(abs(cx), ow.mul(0.5).add(0.07))).mul(kPaint);
    const sillTop = belowSill.mul(step(oy0.sub(0.07), v)).mul(step(v, oy0));
    const sillShadow = belowSill.mul(step(v, oy0.sub(0.07))).mul(step(oy0.sub(0.07).sub(sY.div(sN).mul(0.06).add(0.04)), v));
    col = mix(col, t8.rgb.mul(1.05), sillTop.mul(0.85));
    col = mix(col, col.mul(0.5), sillShadow);
    const louv = smoothstep(0.3, 0.0, fract(v.div(0.055))).mul(0.35);
    col = mix(col, W.fadePaint(t4.rgb, uv, age).mul(float(1).sub(louv)), inSh);
    height = mix(height, float(-0.15), inO.mul(float(1).sub(isDoor.mul(0.5))));

    // chimney soot, far-LOD roof shells, ruin interiors, base courses; snow on anything facing up
    col = mix(col, col.mul(0.25), exp(v.mul(-3.0)).mul(kChim).mul(age.mul(0.7).add(0.3)));
    const ck = t6.w;
    const shellRoof = mix(t6.rgb, t3.rgb, eq(ck, 2)).mul(float(0.85).add(N(uv.mul(0.3)).r.mul(0.3)))
      .mul(float(1).sub(smoothstep(0.35, 0.0, fract(u.div(0.42))).mul(0.18).mul(float(1).sub(eq(ck, 2)))));
    col = mix(col, shellRoof, kShell);
    const inter = mix(mCol.mul(0.7), vec3(0.42, 0.38, 0.33), saturate(float(1).sub(loss).mul(0.8))).mul(0.6);
    col = mix(col, inter, kInt);
    col = mix(col, col.mul(vec3(0.85, 0.83, 0.78)), kBase.mul(0.6));
    const snow = snowOf(cl, upN, uv, I.snow).mul(float(1).sub(kInt));
    col = mix(col, SNOW, snow);

    const winLit = inO.mul(float(1).sub(isDoor)).mul(step(W.hash12(vec2(bi.add(t3.w.mul(13.0)), si.add(kS.mul(0)).add(3.7))), t15.w.mul(interior.U.night).mul(1.15).add(eq(t11.w, 1).mul(eq(si, 0)).mul(interior.U.night).mul(2.0))));
    const wallPool = float(0).toVar();
    Loop(12, ({ i }) => {
      const L4 = lamps.element(i), dl = L4.xyz.sub(positionWorld), d2 = dot(dl, dl);
      wallPool.addAssign(L4.w.mul(float(5).div(float(1).add(d2.mul(0.22)))).mul(saturate(dot(normalize(dl), normalWorldGeometry)).mul(0.8).add(0.2)).mul(smoothstep(300.0, 40.0, d2)));
    });
    masonry.emissiveNode = vec3(1.0, 0.7, 0.4).mul(winLit).mul(float(0.55).add(W.hash12(vec2(bi, si)).mul(0.6)))
      .add(col.mul(vec3(1.0, 0.75, 0.45)).mul(wallPool).mul(interior.U.night).mul(1.6).mul(float(1).sub(inO)))
      .add(col.mul(vec3(0.92, 0.9, 0.84).mul(float(1).sub(interior.U.night.mul(0.7))).add(vec3(1.0, 0.72, 0.42).mul(interior.U.night.mul(0.55))).mul(interior.U.fill)).mul(inS));
    // rain: the one wet surface (materials/wet.js): porous walls darken, damp collects in the joints, the film turns it glossy
    const wetM = I.wet.mul(float(1).sub(kInt)).toVar();
    const metalM = rib.add(pan).mul(float(1).sub(cover)).mul(float(1).sub(bareRust)).mul(0.55);
    const dryR = mix(mix(0.9, 0.8, cover), mix(0.5, 0.38, cmp), sheet).add(dmp.x.mul(-0.15)).add(inO.mul(-0.6).mul(float(1).sub(isDoor)))
      .add(rustS.add(bareRust).min(1).mul(0.35)).max(0.12);
    const wetW = wetSurface(TSL, { color: col, roughness: dryR, wetness: wetM, metal: metalM, cavity: mortar });
    col = wetW.color;
    masonry.colorNode = I.tint(col);
    masonry.roughnessNode = mix(wetW.roughness, float(0.22), kTile);
    masonry.metalnessNode = metalM;
    const macroRelief = N(uv.mul(0.09)).r.mul(0.03).add(N(uv.mul(0.35)).g.mul(0.008)).mul(float(1).sub(timberWall).mul(float(1).sub(conc)));
    masonry.normalNode = bump(height.add(macroRelief).mul(float(1).sub(kShell)).add(snow.mul(0.01)));
  }

  // ---- ROOF ------------------------------------------------------------------------------------------------------
  const roof = new THREE.MeshStandardNodeMaterial();
  {
    const R = reader(), I = inst(R);
    const t3 = R(3), t6 = R(6), t7 = R(7), t10 = R(10), cl = R(12), t15 = R(15);
    const s = a0.x, t = a0.y, kind = a0.w;
    const uv = vec2(s, t).toVar();
    const age = W.ageOf(t7.w).mul(float(1.5).sub(t15.x)).min(1).toVar();
    const ck = t6.w;
    const coppi = eq(ck, 0), slate = eq(ck, 1), flat = eq(ck, 2), kawara = eq(ck, 3), thatch = eq(ck, 4), shingle = eq(ck, 5), ptile = eq(ck, 6), seam = eq(ck, 7), sod = eq(ck, 8);
    const barrel = coppi.add(kawara).toVar(), plates = slate.add(shingle).add(ptile).toVar();
    const kSurf = eq(kind, 0), kRidge = eq(kind, 1), kEdge = eq(kind, 3), kPot = eq(kind, 4), kOni = eq(kind, 5), kTile = eq(kind, 6);
    const fw = fwidth(s).add(fwidth(t)).toVar();
    const detail = smoothstep(0.08, 0.015, fw).toVar();

    // barrel tiles: coppi (0.42 m pairs) or kawara (0.30 m, rounder, glazed)
    const P = mix(0.42, 0.30, kawara), Lt = mix(0.40, 0.30, kawara);
    const course = floor(t.div(Lt)).toVar();
    const sj = s.add(W.hash12(vec2(course, 2.3)).sub(0.5).mul(mix(0.02, 0.004, kawara)));
    const x = fract(sj.div(P)).toVar(), tt = fract(t.div(Lt)).toVar();
    const xc = x.sub(0.25).div(0.25);
    const hCh = float(0.012).add(xc.mul(xc).mul(0.045));
    const xv = x.sub(0.75).div(mix(0.215, 0.24, kawara));
    const hCv = float(0.045).add(sqrt(saturate(float(1).sub(xv.mul(xv)))).mul(mix(0.07, 0.06, kawara))).mul(step(abs(xv), 1));
    const isCover = step(hCh, hCv).mul(barrel).toVar();
    const hC = max(hCh, hCv).add(float(1).sub(tt).mul(0.022)).toVar();
    const tileIdC = W.hash12(vec2(floor(sj.div(P)).mul(2).add(isCover), course));
    // flat plates: slate 0.30×0.22, shingle 0.14×0.18, plain tile 0.17×0.11
    const psz = mix(mix(vec2(0.30, 0.22), vec2(0.14, 0.18), shingle), vec2(0.17, 0.11), ptile).toVar();
    const sb = blockCell(uv, psz).toVar();
    const ttS = fract(t.div(psz.y));
    const hS = float(1).sub(ttS).mul(mix(0.009, 0.012, shingle.add(ptile).min(1))).add(sb.z.sub(0.5).mul(0.003)).add(smoothstep(0.0, 0.004, sb.x).mul(0.002)).toVar();
    const gapS = smoothstep(0.004, 0.0015, sb.x).mul(step(0.02, ttS)).mul(detail);
    // thatch: straw strands down the slope in soft courses; sod: grass tufts; metal: standing seams every 0.5 m
    const straw = N(vec2(s.mul(9.0), t.mul(0.6))).b.mul(0.6).add(N(vec2(s.mul(22.0), t.mul(1.5))).g.mul(0.4)).toVar();
    const hT = straw.mul(0.03).add(float(1).sub(fract(t.div(0.35))).mul(0.02));
    const grass = N(uv.mul(3.0)).b.mul(0.6).add(N(uv.mul(0.6)).r.mul(0.4)).toVar();
    const fs = fract(s.div(0.5));
    const seamH = smoothstep(0.03, 0.0, min(fs, float(1).sub(fs)).mul(0.5)).mul(0.03);
    const hF = N(uv.mul(1.4)).b.mul(0.006).add(N(uv.mul(0.3)).r.mul(0.01));
    let height = barrel.mul(hC).add(plates.mul(hS)).add(flat.mul(hF)).add(thatch.mul(hT)).add(sod.mul(grass.mul(0.04))).add(seam.mul(seamH)).mul(detail).toVar();

    const tileId = barrel.mul(tileIdC).add(plates.mul(sb.y)).add(float(0.5).mul(flat.add(thatch).add(sod).add(seam))).toVar();
    const tileId2 = barrel.mul(W.hash12(vec2(tileIdC.mul(91.0), 4.1))).add(plates.mul(sb.z)).toVar();
    const base = t6.rgb.toVar();
    const terr = base.mul(float(0.72).add(tileId.mul(0.5))).mul(mix(vec3(1), vec3(1.12, 0.92, 0.78), tileId2.mul(coppi)))
      .mul(mix(vec3(1), vec3(0.93, 0.98, 1.03), smoothstep(0.85, 0.97, tileId2)));
    const kawC = base.mul(float(0.85).add(tileId.mul(0.25)));
    const barrelC = mix(mix(terr, terr.mul(1.15).add(0.04), isCover.mul(smoothstep(0.02, 0.1, hC)).mul(0.5).mul(age)), kawC, kawara);
    const plateC = base.mul(float(0.78).add(tileId.mul(0.42))).mul(mix(vec3(1), mix(vec3(1.08, 0.96, 1.1), vec3(0.95, 1.06, 0.98), tileId2), slate.mul(0.6)))
      .mul(mix(float(1), float(0.85).add(N(vec2(s.mul(8.0), t.mul(0.5))).b.mul(0.3)), shingle));
    const shingleAged = mix(plateC, vec3(0.42, 0.41, 0.40).mul(float(0.85).add(tileId.mul(0.3))), age.mul(shingle).mul(0.8));
    const strawC = mix(base, vec3(0.38, 0.35, 0.30), age.mul(0.7)).mul(float(0.7).add(straw.mul(0.5)));
    const sodC = mix(vec3(0.16, 0.22, 0.07), vec3(0.35, 0.33, 0.16), N(uv.mul(0.5)).g).mul(float(0.7).add(grass.mul(0.6)));
    const seamC = base.mul(float(0.9).add(N(uv.mul(0.1)).r.mul(0.15))).mul(float(1).sub(seamH.mul(4.0)));
    const plasterC = t3.rgb.mul(float(0.94).add(N(uv.mul(0.2)).g.mul(0.08)));
    let col = barrel.mul(barrelC).add(plates.mul(shingleAged)).add(flat.mul(plasterC)).add(thatch.mul(strawC)).add(sod.mul(sodC)).add(seam.mul(seamC)).toVar();
    col = col.mul(mix(float(1), smoothstep(0.0, 0.05, hCh).mul(0.4).add(0.6), barrel.mul(float(1).sub(isCover)).mul(detail).mul(float(1).sub(kTile))));
    col = mix(col, col.mul(0.25), gapS.mul(plates));

    // weathering: dirt washed downhill, lichen, moss low down and in channels, missing tiles; climate steers it
    const grow = float(1).add(cl.x.mul(1.1)).sub(cl.y.mul(0.8)).max(0).mul(t10.w.add(I.moss)).mul(float(1).sub(kawara.mul(0.8))).mul(float(1).sub(thatch.mul(0.85))).toVar(); /* glazed kawara and fresh straw shed lichen */
    const dirtS = N(vec2(s.mul(1.3), t.mul(0.12))).b.mul(0.6).add(N(uv.mul(0.07)).r.mul(0.4));
    col = mix(col, col.mul(vec3(0.62, 0.58, 0.52)), saturate(dirtS.sub(0.3)).mul(age).mul(U.dirt).mul(0.9).mul(float(1).sub(sod)));
    const lich = W.lichen(uv.mul(1.6), float(1), age, grow.mul(float(1).sub(flat.mul(0.7))).mul(float(1).sub(seam.mul(0.8))).mul(0.8)).toVar();
    col = mix(col, vec3(0.80, 0.66, 0.30), lich.x.mul(mix(float(1), isCover.mul(0.6).add(0.4), barrel)).mul(float(1).sub(sod)));
    col = mix(col, mix(vec3(0.58, 0.60, 0.52), vec3(0.30, 0.38, 0.20), cl.x), lich.y.mul(0.85).mul(float(1).sub(sod)));
    const mossN = N(uv.mul(0.8)).g;
    const moss = smoothstep(0.6, 0.2, t.div(2.5).add(mossN.mul(0.5))).mul(float(1).sub(isCover.mul(0.6)))
      .mul(saturate(age.mul(U.lichen).mul(grow).mul(1.2).sub(0.3))).mul(float(1).sub(flat).sub(sod).max(0)).toVar();
    col = mix(col, vec3(0.20, 0.25, 0.10), moss.mul(0.8));
    height = height.add(lich.x.add(lich.y).mul(0.0015).add(moss.mul(0.004)));
    const broken = step(tileId2, age.mul(age).mul(0.04)).mul(barrel.add(plates)).mul(kSurf);
    // a real tile mesh is lit by its own shape: only the fine surface (lichen, grain) is bumped
    height = mix(height, lich.x.add(lich.y).mul(0.0015).add(N(uv.mul(3.0)).b.mul(0.001)), kTile);
    col = mix(col, vec3(0.04, 0.035, 0.03), broken);
    const stain = smoothstep(0.55, 0.75, N(uv.mul(0.12)).g).mul(age).mul(flat);
    col = mix(col, col.mul(vec3(0.72, 0.70, 0.64)), stain);
    col = mix(col, col.mul(0.4), W.crack(uv, float(0.4), age).mul(flat));
    col = mix(col, mix(col, vec3(0.85, 0.82, 0.76), 0.25), cl.y.mul(age).mul(0.6)); /* sun-bleached */

    // ridge caps, tile ends, pots and onigawara
    const rj = smoothstep(0.03, 0.0, abs(fract(s.div(0.4)).sub(0.5)).sub(0.47).abs());
    const ridgeC = mix(mix(base, vec3(0.42, 0.40, 0.38), slate.mul(0.5)).mul(float(0.85).add(W.hash12(vec2(floor(s.div(0.4)), 7.0)).mul(0.3))), vec3(0.75, 0.72, 0.66), rj.mul(0.7).mul(float(1).sub(kawara)));
    col = mix(col, mix(ridgeC, strawC.mul(0.9), thatch), kRidge);
    const xe = fract(s.div(P));
    const mouth = smoothstep(0.17, 0.13, length(vec2(xe.sub(0.75).mul(P), t.sub(0.01)))).mul(barrel);
    const edgeC = mix(mix(base.mul(0.8), vec3(0.03), mouth.mul(0.9)), strawC.mul(0.8), thatch);
    col = mix(col, mix(edgeC, plasterC.mul(0.9), flat), kEdge);
    const potC = vec3(0.56, 0.27, 0.15).mul(float(0.9).add(N(uv.mul(2.0)).r.mul(0.2)));
    col = mix(col, mix(potC, potC.mul(0.2), smoothstep(0.25, 0.45, t)), kPot);
    col = mix(col, base.mul(0.7).add(0.02), kOni);
    // snow on the slopes, sliding off the steepest
    const snow = snowOf(cl, normalWorldGeometry.y, uv, I.snow).mul(float(1).sub(kPot));
    col = mix(col, SNOW, snow);

    const roofR = barrel.mul(mix(0.82, 0.42, kawara)).add(slate.mul(0.62)).add(flat.mul(0.9)).add(thatch.mul(0.95)).add(shingle.mul(0.85))
      .add(ptile.mul(0.8)).add(seam.mul(0.42)).add(sod.mul(0.95)).add(moss.mul(0.1)).min(1).max(0.1);
    const roofM = seam.mul(0.55).mul(float(1).sub(age.mul(0.5))), roofW = wetSurface(TSL, { color: col, roughness: roofR, wetness: I.wet.mul(float(1).sub(thatch.add(sod).min(1))), metal: roofM, cavity: seam.mul(0.5) });
    roof.colorNode = I.tint(roofW.color);
    roof.roughnessNode = roofW.roughness;
    roof.metalnessNode = roofM;
    roof.normalNode = bump(height.mul(kSurf.add(kRidge.mul(0.3)).add(kTile)).add(snow.mul(0.01)));
  }

  // ---- WOOD ------------------------------------------------------------------------------------------------------
  // kinds: 0 louvred, 1 planks, 2 panels, 3 painted frame, 4 raw timber, 5 koshi lattice, 6 mashrabiya lattice,
  //        7 fabric (noren, awnings), 8 flowers in a box, 9 painted timber (vermilion posts)
  const wood = new THREE.MeshStandardNodeMaterial();
  {
    const R = reader(), I = inst(R);
    const t4 = R(4), t5 = R(5), t7 = R(7), cl = R(12), t14 = R(14), t15 = R(15);
    const inW = step(65535.5, a0.w), u = a0.x, v = a0.y, pk = a0.w.sub(inW.mul(65536)).toVar(); /* + 65536: inside a walk-in interior */
    const kind = pk.mod(16).toVar(), wh = floor(pk.div(16));
    const lw = wh.mod(64).mul(0.05).toVar(), lh = floor(wh.div(64)).mul(0.05).toVar();
    const uv = vec2(u, v).toVar();
    const age = W.ageOf(t7.w).mul(float(1.5).sub(t15.x)).min(1).toVar();
    const kLouv = eq(kind, 0), kPlank = eq(kind, 1), kPanel = eq(kind, 2), kFrame = eq(kind, 3), kRaw = eq(kind, 4);
    const kLat = eq(kind, 5), kMash = eq(kind, 6), kFab = eq(kind, 7), kFlow = eq(kind, 8), kPaintT = eq(kind, 9);
    const fw = fwidth(u).add(fwidth(v)).toVar();
    const detail = smoothstep(0.03, 0.006, fw).toVar();
    const eL = min(min(u, lw.sub(u)), min(v, lh.sub(v))).toVar();
    const inner = step(0.06, min(u, lw.sub(u))).mul(step(0.08, min(v, lh.sub(v)))).mul(step(0.035, abs(v.sub(lh.mul(0.5)))));
    const sl = fract(v.div(0.055));
    const hL = mix(float(0.012), sl.mul(0.012), inner);
    const slShade = mix(float(1), smoothstep(0.0, 0.35, sl).mul(0.55).add(0.45), inner.mul(detail));
    const pb = fract(u.div(0.13)), groove = smoothstep(0.06, 0.0, min(pb, float(1).sub(pb)));
    const hP = float(0.01).sub(groove.mul(0.006));
    const plankId = W.hash12(vec2(floor(u.div(0.13)), 3.3));
    const pu = u.div(lw.max(0.1)).mul(2), pv = v.div(lh.max(0.1)).mul(3), fu = fract(pu), fv = fract(pv);
    const pe = min(min(fu, float(1).sub(fu)).mul(lw.mul(0.5)), min(fv, float(1).sub(fv)).mul(lh.div(3))).sub(0.05);
    const hPn = smoothstep(0.0, 0.035, pe).mul(0.012).add(step(0.0, pe.negate()).mul(0.004));
    // lattices: koshi = vertical slats 3 cm every 5 cm; mashrabiya = turned-wood diagonal grid; gaps are dark
    const fl = fract(u.div(0.05)), slat = step(fl, 0.6).max(step(lh.sub(0.06), v)).max(step(v, 0.06)).max(step(u, 0.05)).max(step(lw.sub(0.05), u));
    const m1 = fract(u.add(v).div(0.09)), m2 = fract(u.sub(v).div(0.09));
    const mash = step(0.55, max(min(m1, float(1).sub(m1)), min(m2, float(1).sub(m2))).mul(2)).oneMinus().max(step(eL, 0.05));
    const gap = kLat.mul(float(1).sub(slat)).add(kMash.mul(float(1).sub(mash))).toVar();
    // fabric: soft folds, awning stripes 25 cm; flowers: leaves with geranium dots
    const stripe = step(0.5, fract(u.div(0.5))).mul(step(1.2, lw));
    const folds = N(vec2(u.mul(3.0), v.mul(0.3))).b;
    const fN = N(uv.mul(6.0)).b, fN2 = N(uv.mul(2.2).add(0.5)).g;
    const bloom = step(0.68, fN).mul(step(0.4, fN2));
    let height = mix(mix(mix(hL, hP, kPlank), hPn, kPanel), float(0.01), kFrame.add(kRaw).add(kPaintT)).add(kFab.mul(folds.mul(0.01))).add(kFlow.mul(fN.mul(0.05))).mul(detail).toVar();
    height = height.sub(gap.mul(0.03));

    const paint0 = mix(t4.rgb, t5.rgb, kFrame).toVar();
    const coastHum = cl.w.add(cl.x.mul(0.5));
    const paint = W.fadePaint(paint0, uv.mul(3.0), age.mul(float(1).add(cl.y.mul(0.6)))).mul(float(1).add(plankId.sub(0.5).mul(0.08).mul(kPlank))).toVar();
    const grainN = N(vec2(u.mul(1.5), v.mul(22.0)).add(plankId.mul(7.0))).b;
    const rawC = t14.rgb.mul(float(0.8).add(grainN.mul(0.4)));
    const bare = mix(rawC, vec3(0.47, 0.45, 0.42).mul(float(0.8).add(grainN.mul(0.4))), age.mul(float(0.6).add(cl.y.mul(0.4)))).mul(float(1).sub(cl.x.mul(0.2))).toVar();
    const edgeF = smoothstep(0.12, 0.0, eL).add(smoothstep(0.4, 0.0, v).mul(0.6));
    const pl = W.peel(uv.mul(2.0), edgeF, age.mul(float(1).add(coastHum.mul(0.7))).min(1)).mul(float(1).sub(kRaw).sub(kFab).sub(kFlow).sub(kLat).sub(kMash).max(0)).toVar();
    let col = mix(paint, bare, pl).toVar();
    col = mix(col, rawC.mul(float(1).sub(age.mul(0.3))), kRaw.add(kLat).add(kMash).min(1));
    col = col.mul(slShade.mul(kLouv).add(float(1).sub(kLouv))).mul(float(1).sub(groove.mul(0.45).mul(kPlank).mul(detail)));
    col = mix(col, vec3(0.02, 0.018, 0.016), gap);
    const fabC = mix(t4.rgb, vec3(0.92, 0.9, 0.85), stripe).mul(float(0.8).add(folds.mul(0.35)));
    col = mix(col, W.fadePaint(fabC, uv, age), kFab);
    col = mix(col, mix(vec3(0.12, 0.25, 0.08).mul(float(0.6).add(fN2.mul(0.8))), mix(vec3(0.85, 0.12, 0.12), vec3(0.95, 0.55, 0.7), step(0.6, fN2)), bloom), kFlow);
    const kCanvas = eq(kind, 11);
    col = mix(col, vec3(0.86, 0.84, 0.78).mul(float(0.82).add(folds.mul(0.3))).mul(float(1).sub(age.mul(0.2))), kCanvas);
    const kLeaf = eq(kind, 10), leafN = N(positionWorld.xz.add(positionWorld.yy.mul(0.7)).mul(0.9)).b.mul(0.6).add(N(positionWorld.xy.mul(2.3)).g.mul(0.4));
    col = mix(col, mix(vec3(0.07, 0.15, 0.04), vec3(0.22, 0.32, 0.10), leafN).mul(float(0.7).add(normalWorldGeometry.y.mul(0.3))), kLeaf);
    height = height.add(kLeaf.mul(leafN.mul(0.15)));
    col = mix(col, col.mul(vec3(0.6, 0.57, 0.5)), smoothstep(0.5, 0.0, v).mul(age).mul(0.45).mul(float(1).sub(kFlow)));
    const snow = snowOf(cl, normalWorldGeometry.y, uv, I.snow);
    col = mix(col, vec3(0.92, 0.94, 0.97), snow);
    height = height.add(pl.mul(-0.0015));

    // at night, rooms behind lattices glow through the gaps, by the building's occupancy
    const panel = W.hash12(floor(positionWorld.xz.mul(0.8)).add(floor(positionWorld.y.mul(0.4))));
    const litW = step(panel, t15.w.mul(interior.U.night).mul(1.2));
    wood.emissiveNode = vec3(1.0, 0.66, 0.34).mul(gap).mul(litW).mul(1.4).add(col.mul(vec3(0.92, 0.9, 0.84).mul(float(1).sub(interior.U.night.mul(0.7))).add(vec3(1.0, 0.72, 0.42).mul(interior.U.night.mul(0.55))).mul(interior.U.fill)).mul(inW));
    wood.colorNode = I.tint(col);
    wood.roughnessNode = mix(mix(0.55, 0.8, age), 0.9, pl.max(kRaw).max(kFab).max(kFlow));
    wood.metalnessNode = float(0);
    wood.normalNode = bump(height);
  }

  // ---- GLASS: opaque; Fresnel sky reflection over an interior-mapped room; shoji paper; lanterns; stained glass -----
  const glass = new THREE.MeshStandardNodeMaterial();
  {
    const R = reader(), I = inst(R);
    const t5 = R(5), t7 = R(7), t11 = R(11), t15 = R(15);
    const gu = a0.x, gv = a0.y, pk = a0.w;
    const seed = pk.mod(8).div(8).toVar(), wh = floor(pk.div(8));
    const gw = wh.mod(64).mul(0.05).max(0.1).toVar(), gh = floor(wh.div(64)).mod(64).mul(0.05).max(0.1).toVar(), gk = floor(wh.div(4096)).toVar();
    const kGlass = eq(gk, 0).add(eq(gk, 4)), kShoji = eq(gk, 1), kLamp = eq(gk, 2), kStain = eq(gk, 3), kSign = eq(gk, 5);
    const age = W.ageOf(t7.w).mul(float(1.5).sub(t15.x)).min(1).toVar();
    const cols = floor(t5.w.div(16)).max(1).mul(float(1).add(kShoji.mul(1))), rows = t5.w.mod(16).max(1).mul(float(1).add(kShoji.mul(1.5)));
    const bu = fract(gu.mul(cols)), bv = fract(gv.mul(rows));
    const barU = min(bu, float(1).sub(bu)).mul(gw.div(cols)), barV = min(bv, float(1).sub(bv)).mul(gh.div(rows));
    const bar = step(min(barU, barV), mix(0.014, 0.008, kShoji)).mul(float(1).sub(kLamp)).mul(float(1).sub(eq(gk, 4))).toVar();
    const pane = vec2(floor(gu.mul(cols)), floor(gv.mul(rows)));
    const wav = N(vec2(gu.mul(gw).mul(1.8), gv.mul(gh).mul(1.8)).add(pane.mul(0.37)).add(seed.mul(9.0))).rg.sub(0.5).mul(0.12);
    const V = normalize(positionWorld.sub(cameraPosition)).toVar();
    const n = normalize(normalWorldGeometry.add(vec3(wav.x, wav.y, wav.x.negate())));
    const Rr = reflect(V, n).toVar();
    // below the horizon a glass wall mirrors ground and the town's haze, blending through the horizon, not a hard line
    const skyC = mix(mix(sky.ground, sky.horizon.mul(0.7), smoothstep(-0.35, 0.0, Rr.y)), mix(sky.horizon, sky.zenith, saturate(Rr.y.mul(1.6))), smoothstep(-0.02, 0.06, Rr.y));
    const sunGlint = pow(saturate(dot(Rr, sky.sunDir)), 400).mul(sky.sunColor).mul(6.0);
    const fres = float(0.04).add(float(0.96).mul(pow(float(1).sub(saturate(dot(V.negate(), n))), 5))).toVar();
    const daylight = dot(sky.sunColor, vec3(0.3)).add(dot(sky.horizon, vec3(0.4))).mul(sky.exposure);
    // curtain wall (11): u, v in metres; gw = mullion pitch, gh + 1 = floor to floor; a spandrel at the foot of each floor;
    const kCur = eq(gk, 11).toVar(), cFH = gh.add(1.0), spanH = 0.28;
    const cCol = floor(gu.div(gw)), cFl = floor(gv.div(cFH)), cU = fract(gu.div(gw)).toVar(), cV = fract(gv.div(cFH)).toVar();
    const cVis = clamp(cV.sub(spanH).div(1 - spanH), 0, 1);
    const rseed = mix(seed, W.hash12(vec2(floor(cCol.div(5)), cFl).add(seed.mul(13.0))), kCur);
    const room = interior.room(mix(gu, cU, kCur), mix(gv, cVis, kCur), gw, mix(gh, cFH.mul(1 - spanH), kCur), rseed, t11.w, daylight, t15.w).toVar();
    const inside = room;
    const grime = smoothstep(0.25, 0.0, min(min(gu, float(1).sub(gu)), min(gv, float(1).sub(gv))).mul(gw.min(gh)).mul(4.0))
      .add(N(vec2(gu, gv).mul(2.0)).g.mul(0.5)).mul(age).mul(0.35).min(0.8);
    const barC = W.fadePaint(t5.rgb, vec2(gu, gv).mul(3.0), age);
    // shoji: white washi paper glowing faintly with room light, kumiko lattice; lantern: warm paper; stained: coloured panes
    const paper = vec3(0.86, 0.84, 0.76).mul(float(0.9).add(N(vec2(gu, gv).mul(3.0)).b.mul(0.15))).mul(float(1).sub(age.mul(0.25)));
    const lampGlow = vec3(1.0, 0.62, 0.3).mul(float(0.35).add(interior.U.lampsOn.mul(2.5)).add(interior.U.night.mul(6.0))).mul(smoothstep(0.0, 0.3, min(gv, float(1).sub(gv))).mul(0.6).add(0.4));
    const stainC = mix(mix(vec3(0.6, 0.08, 0.1), vec3(0.1, 0.2, 0.6), step(0.5, W.hash12(pane.add(seed)))), vec3(0.75, 0.6, 0.15), step(0.8, W.hash12(pane.add(3.1))));
    glass.colorNode = mix(mix(mix(vec3(0.01), vec3(0.30, 0.29, 0.26), grime.mul(kGlass)), paper, kShoji.add(kLamp.mul(0.6)).min(1)), barC.mul(float(1).add(kShoji.mul(-0.5))), bar);
    glass.emissiveNode = skyC.mul(fres).add(sunGlint.mul(fres)).mul(float(1).sub(grime.mul(0.7))).mul(kGlass.add(kStain.mul(0.5))).mul(sky.exposure)
      .add(inside.mul(kGlass)).add(room.mul(0.12).mul(kShoji)).add(vec3(1.0, 0.72, 0.42).mul(kShoji).mul(step(seed, t15.w.mul(interior.U.night).mul(1.2))).mul(1.1)).add(lampGlow.mul(kLamp)).add(stainC.mul(daylight.mul(0.25)).mul(kStain))
      .mul(float(1).sub(bar));
    // signs: a neon hue per sign, blocky "characters" in rows, faint by day and bright at night
    const hue = fract(seed.mul(5.3)), signC = mix(mix(mix(vec3(1.0, 0.25, 0.35), vec3(0.25, 0.65, 1.0), step(0.25, hue)), mix(vec3(1.0, 0.85, 0.25), vec3(0.4, 1.0, 0.55), step(0.75, hue)), step(0.5, hue)), vec3(1.0, 0.95, 0.9), step(0.9, fract(seed.mul(17.0))));
    const cell = floor(vec2(gu.mul(gw).div(0.16), gv.mul(gh).div(0.2)));
    const glyph = step(0.42, W.hash12(cell.add(seed.mul(31.0)))).mul(step(0.08, fract(gv.mul(gh).div(0.2)))).mul(step(0.1, fract(gu.mul(gw).div(0.16))));
    const signLit = mix(signC.mul(0.25), vec3(0.95), glyph.mul(0.7)).mul(float(0.35).add(interior.U.night.mul(4.0)));
    glass.colorNode = mix(glass.colorNode, signC.mul(0.35).add(glyph.mul(0.4)), kSign);
    glass.emissiveNode = mix(glass.emissiveNode, signLit, kSign);
    // sci-fi: 6 light strip, 7 solar cells, 8 holographic screen, 9 glowing membrane. Hue from the seed's eight steps.
    const kStrip = eq(gk, 6), kSolar = eq(gk, 7), kHolo = eq(gk, 8), kMem = eq(gk, 9);
    const hi = floor(seed.mul(8).add(0.5)).mod(8);
    const hueC = mix(mix(mix(vec3(0.1, 0.85, 1.0), vec3(1.0, 0.15, 0.65), step(0.5, hi)), mix(vec3(1.0, 0.55, 0.12), vec3(0.85, 0.92, 1.0), step(2.5, hi)), step(1.5, hi)),
      mix(mix(vec3(1.0, 0.08, 0.06), vec3(0.2, 1.0, 0.4), step(4.5, hi)), mix(vec3(0.25, 0.4, 1.0), vec3(0.62, 0.25, 1.0), step(6.5, hi)), step(5.5, hi)), step(3.5, hi));
    const night = interior.U.night;
    const stripGlow = hueC.mul(float(0.45).add(night.mul(3.5))).mul(smoothstep(0.0, 0.35, min(gv, float(1).sub(gv))).mul(0.5).add(0.5));
    const cellUV = vec2(gu.mul(gw), gv.mul(gh)), cf = fract(cellUV.div(0.16));
    const cellLine = step(0.92, max(cf.x, cf.y)).max(step(0.97, fract(cellUV.x.div(1.0)).max(fract(cellUV.y.div(1.65)))));
    const solarC = mix(vec3(0.015, 0.025, 0.07), vec3(0.55, 0.57, 0.6), cellLine);
    const sline = smoothstep(0.5, 0.0, abs(fract(cellUV.y.div(0.035)).sub(0.5))).mul(0.35);
    const hcell = floor(cellUV.div(vec2(0.3, 0.4))), hblock = step(0.45, W.hash12(hcell.add(seed.mul(17.0)))).mul(step(0.12, fract(cellUV.x.div(0.3)))).mul(step(0.15, fract(cellUV.y.div(0.4))));
    const bigGlyph = step(0.55, W.hash12(floor(cellUV.div(vec2(1.2, 1.6))).add(seed.mul(3.0))));
    const holoC = hueC.mul(hblock.mul(0.8).add(bigGlyph.mul(0.25)).add(0.12)).mul(float(1).sub(sline)).mul(float(0.5).add(night.mul(3.0)));
    const vein = smoothstep(0.08, 0.0, abs(N(cellUV.mul(0.7).add(seed.mul(5.0))).g.sub(0.5))).add(smoothstep(0.06, 0.0, abs(N(cellUV.mul(1.9)).b.sub(0.5))).mul(0.5));
    const memC = hueC.mul(float(0.25).add(vein.mul(0.9))).mul(float(0.35).add(night.mul(2.5))).mul(smoothstep(0.0, 0.25, min(min(gu, float(1).sub(gu)), min(gv, float(1).sub(gv)))).mul(0.6).add(0.4));
    const kCan = eq(gk, 10);
    const pw = positionWorld.toVar(), leafN = N(pw.xz.mul(0.35)).g.mul(0.6).add(N(pw.xz.mul(1.3)).b.mul(0.4));
    const garden = mix(vec3(0.05, 0.10, 0.04), vec3(0.16, 0.24, 0.08), leafN).add(step(0.78, leafN).mul(vec3(0.25, 0.08, 0.12))).mul(daylight.mul(0.5).add(0.05))
      .add(vec3(1.0, 0.7, 0.45).mul(night).mul(0.05).mul(smoothstep(0.4, 0.6, N(pw.xz.mul(0.08)).r)));
    const canC = skyC.mul(fres).add(sunGlint.mul(fres)).mul(sky.exposure).add(garden.mul(float(1).sub(fres)));
    const kFx = kStrip.add(kSolar).add(kHolo).add(kMem).add(kCan).min(1);
    // curtain tints by the seed's eight steps: blue-green, silver, bronze, black, blue, green, gold, clear
    const tintC = mix(mix(mix(vec3(0.04, 0.10, 0.10), vec3(0.11, 0.12, 0.13), step(0.5, hi)), mix(vec3(0.10, 0.07, 0.04), vec3(0.015, 0.016, 0.02), step(2.5, hi)), step(1.5, hi)),
      mix(mix(vec3(0.03, 0.05, 0.11), vec3(0.03, 0.09, 0.06), step(4.5, hi)), mix(vec3(0.15, 0.11, 0.04), vec3(0.05, 0.06, 0.06), step(6.5, hi)), step(5.5, hi)), step(3.5, hi));
    const reflAmt = mix(mix(float(0.28), float(0.55), eq(hi, 1).add(eq(hi, 6))), float(0.12), eq(hi, 7)).add(eq(hi, 3).mul(0.08));
    const cfw = fwidth(gu).add(fwidth(gv)).toVar(), cNear = smoothstep(0.12, 0.03, cfw);
    const mull = step(min(cU, float(1).sub(cU)).mul(gw), 0.045).max(step(min(abs(cV.sub(spanH)), min(cV, float(1).sub(cV))).mul(cFH), 0.035)).mul(cNear);
    const span = step(cV, spanH), plant = eq(cFl.mod(20), 19);
    const louv = smoothstep(0.35, 0.0, abs(fract(gv.div(0.18)).sub(0.5))).mul(cNear);
    const fresC = fres.max(reflAmt), reflC = skyC.mul(fresC).add(sunGlint.mul(fresC)).mul(sky.exposure);
    const curVis = reflC.add(room.mul(float(1).sub(fresC)));
    const curSpan = reflC.mul(0.85).add(tintC.mul(daylight).mul(0.25));
    const curLouv = vec3(0.10, 0.10, 0.11).mul(float(1).sub(louv.mul(0.6))).mul(daylight).add(reflC.mul(0.15));
    const avgMull = float(1).sub(cNear).mul(0.06); /* far away the frames still dull the glass a little */
    const curE = mix(mix(curVis, curSpan, span), curLouv, plant).mul(float(1).sub(mull)).mul(float(1).sub(avgMull));
    const curC = mix(mix(mix(tintC, tintC.mul(0.8).add(t5.rgb.mul(0.08)), span), vec3(0.18), plant), t5.rgb.mul(0.8), mull);
    glass.colorNode = mix(glass.colorNode, mix(mix(mix(mix(vec3(0.08), solarC, kSolar), vec3(0.02), kHolo), vec3(0.04, 0.08, 0.07), kMem), vec3(0.01), kCan), kFx);
    glass.emissiveNode = mix(glass.emissiveNode, canC.mul(kCan).add(stripGlow.mul(kStrip)).add(skyC.mul(fres).add(sunGlint.mul(fres)).mul(sky.exposure).mul(kSolar)).add(holoC.mul(kHolo)).add(memC.mul(kMem)), kFx);
    glass.roughnessNode = mix(mix(mix(mix(mix(0.12, 0.5, grime), 0.9, kShoji.add(kLamp).min(1)), 0.6, bar), 0.35, kSign), mix(mix(mix(0.4, 0.1, kSolar), 0.3, kMem), 0.06, kCan), kFx);
    glass.roughnessNode = wetSurface(TSL, { color: vec3(0), roughness: glass.roughnessNode.max(0.04), wetness: I.wet }).roughness;
    glass.colorNode = mix(glass.colorNode, curC, kCur);
    glass.emissiveNode = mix(glass.emissiveNode, curE, kCur);
    glass.roughnessNode = mix(glass.roughnessNode, mix(float(0.05), float(0.4), mull.add(plant).min(1)), kCur);
    // skylight glazing (12): roof and screen glass with no rooms behind it; from below it shows the sky along the view
    const kSkyL = eq(gk, 12), skyV = mix(mix(sky.ground, sky.horizon.mul(0.7), smoothstep(-0.35, 0.0, V.y)), mix(sky.horizon, sky.zenith, saturate(V.y.mul(1.6))), smoothstep(-0.02, 0.06, V.y));
    glass.colorNode = mix(glass.colorNode, vec3(0.02), kSkyL);
    glass.emissiveNode = mix(glass.emissiveNode, skyV.mul(0.8).add(skyC.mul(fres).add(sunGlint.mul(fres)).mul(0.6)).mul(float(1).sub(grime.mul(0.5))).mul(sky.exposure), kSkyL);
    glass.metalnessNode = float(0);
  }

  // ---- METAL: 0 pipes, 1 railings, 2 AC units, 3 rain chains, 4 wires, 5 bronze finials -------------------------
  const metal = new THREE.MeshStandardNodeMaterial();
  {
    const R = reader(), I = inst(R);
    const t7 = R(7), t11 = R(11), cl = R(12);
    const u = a0.x, v = a0.y, mk2 = a0.w;
    const uv = vec2(u, v).toVar();
    const age = W.ageOf(t7.w).toVar();
    const mk = t11.y;
    const copper = eq(mk, 1).max(eq(mk2, 3)).max(eq(mk2, 5)), zinc = eq(mk, 2).mul(float(1).sub(copper));
    const kAC = eq(mk2, 2), kWire = eq(mk2, 4);
    const n1 = N(uv.mul(vec2(3.0, 0.6))).b.mul(0.6).add(N(uv.mul(0.9)).r.mul(0.4));
    const ca = age.mul(float(1).add(cl.w.mul(1.2)).add(cl.x.mul(0.5))).min(1);
    const corr = smoothstep(float(0.95).sub(ca.mul(0.5)), float(1.0).sub(ca.mul(0.45)), n1).mul(float(1).sub(kWire)).toVar();
    const corrC = mix(mix(vec3(0.30, 0.15, 0.07), vec3(0.22, 0.46, 0.38), copper), vec3(0.62, 0.63, 0.60), zinc);
    const baseC = mix(t7.rgb, mix(t7.rgb, vec3(0.30, 0.18, 0.12), age.mul(0.8)), copper);
    const grilleL = smoothstep(0.3, 0.0, abs(fract(v.div(0.03)).sub(0.5))).mul(kAC).mul(0.6);
    const acC = vec3(0.82, 0.82, 0.80).mul(float(1).sub(grilleL)).mul(float(1).sub(age.mul(0.25)));
    // 6 hazard stripes, 7 white-painted (masts, dishes, landing gear), 8 dark machine greebles
    const kHaz = eq(mk2, 6), kWhite = eq(mk2, 7), kDark = eq(mk2, 8), kPaintM = kHaz.add(kWhite).add(kDark).min(1);
    const hz = step(0.5, fract(u.add(v).div(0.32)));
    const chip = smoothstep(float(0.9).sub(age.mul(0.15)), float(0.97).sub(age.mul(0.12)), N(uv.mul(1.1)).g.add(N(uv.mul(4.0)).b.mul(0.25)));
    const paintM = mix(mix(mix(vec3(0.95, 0.68, 0.05), vec3(0.03), hz), vec3(0.82, 0.83, 0.82), kWhite), vec3(0.09, 0.095, 0.1).mul(float(0.8).add(N(uv.mul(2.0)).b.mul(0.4))), kDark)
      .mul(float(1).sub(age.mul(0.2)));
    const paintedM = mix(paintM, mix(vec3(0.3, 0.16, 0.08), vec3(0.4, 0.4, 0.41), kDark), chip.mul(0.8));
    metal.colorNode = I.tint(mix(mix(mix(mix(baseC, corrC, corr.mul(float(0.4).add(age.mul(0.6)))), acC, kAC), vec3(0.03), kWire), paintedM, kPaintM));
    metal.roughnessNode = mix(mix(mix(mix(0.42, 0.5, copper), 0.85, corr.max(age.mul(0.6))), 0.6, kAC.add(kWire).min(1)), mix(0.45, 0.7, chip), kPaintM).max(0.1);
    metal.metalnessNode = mix(mix(mix(mix(0.25, 0.85, copper.add(zinc).min(1)), 0.1, corr), 0.05, kAC.add(kWire).min(1)), chip.mul(0.5).add(kDark.mul(0.3)), kPaintM);
    metal.roughnessNode = wetSurface(TSL, { color: vec3(0), roughness: metal.roughnessNode, wetness: I.wet, metal: metal.metalnessNode }).roughness;
  }

  // ---- PAVING: 0 asphalt, 1 setts, 2 flagstones, 3 pavement slabs, 4 kerb, 5 gutter, 6 earth or gravel, 7 terrain,
  //      8 Cycladic flags with whitewashed joints, 9 canal water, 10 quay stone. Street lamps light pools at night.
  const paving = new THREE.MeshStandardNodeMaterial();
  {
    const R = reader(), I = inst(R);
    const t3 = R(3), t7 = R(7), t8 = R(8), t10 = R(10), cl = R(12);
    const inP = step(99.5, a0.w), kind = a0.w.sub(inP.mul(100)).toVar(), u = a0.x, v = a0.y;
    const pw = positionWorld.xz.toVar();
    const age = W.ageOf(t7.w).toVar();
    const k = i => eq(kind, i);
    const fw = fwidth(u).add(fwidth(v)).toVar();
    // setts along the street, 0.12 × 0.2; flags 0.6 × 0.45; slabs 0.6 square; whitewashed Cycladic flags irregular
    const setts = blockCell(vec2(v, u), vec2(0.14, 0.22)).toVar();
    const flags = blockCell(vec2(u, v), vec2(0.62, 0.46)).toVar();
    const slabs = blockCell(vec2(u, v), vec2(0.6, 0.6)).toVar();
    const cyc = stoneCell(pw.mul(0.55)).toVar();
    const isBlock = k(1).add(k(2)).add(k(3)).add(k(5)).add(k(10)).min(1);
    const sizeY = k(1).add(k(5)).mul(0.14).add(k(2).mul(0.46)).add(k(3).add(k(10)).mul(0.6)).max(0.1);
    const cell = mix(mix(slabs, flags, k(2)), setts, k(1).add(k(5)).min(1));
    const jointW = mix(float(0.008), float(0.015), k(1).add(k(5)).min(1));
    const detail = smoothstep(sizeY.mul(0.8), sizeY.mul(0.2), fw).toVar();
    const joint = smoothstep(jointW, jointW.mul(0.3), cell.x).mul(detail).mul(isBlock).toVar();
    const cycJ = smoothstep(0.05, 0.015, cyc.x).mul(k(8)).toVar();
    const nn = N(pw.mul(0.9)).b, big = N(pw.mul(0.05)).r;
    const stone = t10.rgb.mul(float(0.75).add(cell.y.mul(0.45).mul(detail.mul(0.8).add(0.2))));
    const asphalt = vec3(0.13, 0.13, 0.135).mul(float(0.8).add(nn.mul(0.35))).add(big.mul(0.03));
    const kerb = t8.rgb.mul(float(0.8).add(nn.mul(0.25)));
    const earth = vec3(0.50, 0.40, 0.29).mul(float(0.75).add(nn.mul(0.35)).add(big.mul(0.2)));
    const tn = N(pw.mul(0.012)).r.mul(0.6).add(N(pw.mul(0.07)).g.mul(0.4));
    const terrain = mix(mix(vec3(0.17, 0.22, 0.09), vec3(0.30, 0.27, 0.15), smoothstep(0.35, 0.6, tn)), vec3(0.34, 0.26, 0.18), smoothstep(0.62, 0.8, N(pw.mul(0.03).add(0.4)).b)).mul(float(0.85).add(nn.mul(0.3)));
    const cycC = mix(t10.rgb.mul(float(0.8).add(cyc.y.mul(0.4))), t3.rgb, cycJ);
    let col = k(0).mul(asphalt).add(k(1).add(k(2)).add(k(3)).add(k(10)).min(1).mul(stone)).add(k(4).mul(kerb)).add(k(5).mul(stone.mul(0.7)))
      .add(k(6).mul(earth)).add(k(7).mul(terrain)).add(k(8).mul(cycC)).toVar();
    col = mix(col, col.mul(0.55), joint);
    // landing pad: 3 m slabs, a hazard band at the rim, a yellow ring, a white H, a blast mark in the middle
    const padR = fract(kind).mul(100).max(1), pr = length(vec2(u, v)).toVar();
    const pc = blockCell(vec2(u, v), vec2(3.0, 3.0));
    const padJ = smoothstep(0.012, 0.004, pc.x).mul(detail.max(0.3));
    const ringY = smoothstep(0.03, 0.0, abs(pr.sub(padR.mul(0.72))).sub(0.22));
    const hW = padR.mul(0.07), hH = padR.mul(0.3);
    const Hm = step(abs(v), hH).mul(step(abs(abs(u).sub(padR.mul(0.17))), hW)).max(step(abs(v), hW).mul(step(abs(u), padR.mul(0.17))));
    const rimB = step(padR.sub(0.9), pr), hzP = step(0.5, fract(TSL.atan(v, u).mul(padR).div(1.6)));
    const scuff = N(vec2(u, v).mul(0.6)).g.mul(0.4).add(0.6);
    let padC = vec3(0.42, 0.42, 0.41).mul(float(0.85).add(pc.y.mul(0.2))).mul(float(1).sub(padJ.mul(0.4)));
    padC = mix(padC, vec3(0.85, 0.62, 0.06).mul(scuff), ringY.mul(float(1).sub(rimB)));
    padC = mix(padC, vec3(0.88, 0.88, 0.85).mul(scuff), Hm);
    padC = mix(padC, mix(vec3(0.9, 0.66, 0.05), vec3(0.04), hzP), rimB);
    padC = mix(padC, vec3(0.05, 0.045, 0.04), exp(pr.mul(pr).div(padR.mul(padR).mul(0.09)).negate()).mul(float(0.5).add(age.mul(0.5))).mul(N(vec2(u, v).mul(0.3)).r.mul(0.6).add(0.5)).min(0.9));
    col = mix(col, padC, k(11));
    // desert: dry ground goes to sand with wind ripples where the climate is arid
    const ripple = smoothstep(0.3, 0.7, fract(pw.x.mul(0.9).add(pw.y.mul(0.35)).add(N(pw.mul(0.08)).r.mul(3.0)))).mul(0.06);
    const sandC = vec3(0.70, 0.55, 0.38).mul(float(0.85).add(N(pw.mul(0.02)).g.mul(0.3)).sub(ripple));
    col = mix(col, sandC, k(7).add(k(6).mul(0.6)).mul(smoothstep(0.4, 0.9, cl.y)));
    // grime: tyre tracks, oil, puddle stains; wet gutter
    const stain = smoothstep(0.55, 0.8, N(pw.mul(0.15)).g.add(big.mul(0.3))).mul(age).mul(0.35).mul(float(1).sub(k(7)));
    col = col.mul(float(1).sub(stain));
    // canal water: dark, a sky reflection by Fresnel, wind ripples
    const Vw = normalize(cameraPosition.sub(positionWorld)).toVar();
    // ripples at two scales, the fine one turned and faded with distance so wide water never shows the noise tile
    const pwF = fwidth(pw.x).add(fwidth(pw.y));
    const rip = N(pw.mul(0.045)).rg.sub(0.5).mul(0.16).add(N(vec2(pw.x.mul(0.27).add(pw.y.mul(0.13)), pw.y.mul(0.27).sub(pw.x.mul(0.13)))).rg.sub(0.5).mul(0.14).mul(smoothstep(0.6, 0.05, pwF)));
    const nW = normalize(vec3(rip.x, 1, rip.y)), fres = pow(float(1).sub(saturate(dot(Vw, nW))), 4).mul(0.85).add(0.04);
    const Rw = reflect(Vw.negate(), nW);
    const skyW = mix(sky.horizon, sky.zenith, saturate(Rw.y.mul(1.5)));
    col = mix(col, vec3(0.03, 0.05, 0.045), k(9));
    // street-lamp pools: the nearest 32 lamps (updated by the district each frame); also light the ground at dusk
    const pool = float(0).toVar();
    Loop(32, ({ i }) => {
      const L4 = lamps.element(i), d = positionWorld.sub(L4.xyz), d2 = dot(d, d);
      pool.addAssign(L4.w.mul(float(6).div(float(1).add(d2.mul(0.25)))).mul(smoothstep(400.0, 60.0, d2)));
    });
    const night = interior.U.night;
    const wet = k(5).max(k(9));
    const snow = snowOf(cl, normalWorldGeometry.y, pw, I.snow).mul(float(1).sub(k(9)));
    col = mix(col, vec3(0.9, 0.92, 0.95), snow.mul(0.8));
    // rain: the ground darkens, the film in the low spots mirrors the sky and the lamp pools
    // the one wet surface: the damp is patchy (low spots hold more), the joints are cavities that wet first, and the film where it is wettest mirrors the sky
    const lowSpots = N(pw.mul(0.07)).g.mul(0.7).add(N(pw.mul(0.4)).b.mul(0.3));
    const dryR = mix(mix(0.92, 0.55, wet), 0.08, k(9)), onLand = float(1).sub(k(9)).mul(float(1).sub(k(7).mul(0.6)));
    const wetP = wetSurface(TSL, { color: col, roughness: dryR, wetness: I.wet.mul(lowSpots.mul(0.9).add(0.35)).mul(onLand), cavity: joint });
    col = wetP.color;
    paving.colorNode = I.tint(col);
    const wetRefl = wetP.film.mul(0.65).add(I.wet.mul(0.35)).min(1);
    paving.emissiveNode = skyW.mul(fres).mul(k(9).add(wetRefl.mul(0.7)).min(1)).mul(sky.exposure)
      .add(col.mul(vec3(1.0, 0.75, 0.45)).mul(pool).mul(night).mul(3.0)).add(vec3(1.0, 0.72, 0.45).mul(pool).mul(night).mul(wetRefl).mul(0.25))
      .add(col.mul(vec3(0.92, 0.9, 0.84).mul(float(1).sub(interior.U.night.mul(0.7))).add(vec3(1.0, 0.72, 0.42).mul(interior.U.night.mul(0.55))).mul(interior.U.fill)).mul(inP));
    paving.roughnessNode = mix(wetP.roughness, float(0.04), k(9).mul(wetRefl)).max(0.04);
    paving.metalnessNode = float(0);
    paving.normalNode = bump(joint.mul(-0.006).add(cycJ.mul(-0.004)).add(nn.mul(0.003)).add(k(7).mul(tn.mul(0.03))).add(k(9).mul(N(pw.mul(1.7)).b.mul(0.02))));
  }
  const setLamps = list => { for (let i = 0; i < 32; i++) { const l = list[i]; lampData[i].set(l ? l[0] : 0, l ? l[1] : -999, l ? l[2] : 0, l ? (l[3] ?? 1) : 0); } };

  for (const m of [masonry, roof, wood, glass, metal]) m.positionNode = heroHide();
  for (const m of [masonry, roof, wood, glass, metal, paving]) m.side = THREE.FrontSide;
  paving.name = 'building-paving';
  masonry.name = 'building-masonry'; roof.name = 'building-roof'; wood.name = 'building-wood'; glass.name = 'building-glass'; metal.name = 'building-metal';
  return { masonry, roof, wood, glass, metal, paving, interior, setLamps };
}
