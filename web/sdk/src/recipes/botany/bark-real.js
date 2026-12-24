// bark-real.js: BARK AS IT IS ON A TRUNK, in metres. The kit's stack draws every kind from noise frequencies, so an Aleppo pine wore five straight-edged panels 35 cm wide and a birch a dozen marks. Here a row of the bark table (bark.js: plates, lines) says how wide a plate, a flake or a dash is, and the shapes come from the shared volume's cell tile, bent by its grain tile. PLATES torn furrows between long plates; every plate a pile of small flakes, each at its own height and in its own grey; the edges drop in thin layers; some flakes broke off and show orange, the older ones rust NET (an oak, a willow, a cypress, an olive) long dark furrows whose width wanders from nothing to several times their own: where one closes the ridges join, so they merge and split, leaning round the trunk; short shallow cracks cut them into angular plates LINES a smooth white skin with short dark dashes lying across the trunk, thin peeling curls, and black cracked bark: a skirt at the foot, torn diamonds above COST: four or five reads (a net five) of one small 3D texture and three of the table, in a branch only a kind with such a row takes; from a pixel 0.7 of a plate wide on, the row's mean and no texture read (a net one, the dark streaks, until a pixel is 5 cm). NOTHING SHIMMERS: every mark eases into its own mean by the pixel against ITS OWN width (a crack is a tenth of its plate and goes long before it), in the colour and in the height the normal is made of. gate (a node: 0 skips it all) and only: 'plates' (no lines in the shader) are for a host that draws one of the two barkReal(TSL, THREE, { p (metres, the trunk's own space), T (along the branch), foot (metres above the ground), row(i) -> the table's texel i, a, b (the row's two colours), px (a pixel in metres), face (how squarely the surface looks at the eye, 1 to 0, smooth), old (0 to 1: how old a trunk), N (its normal, p's space) }) -> { on, col, h (metres), rough, ao, crack (0 on a plate, 1 in a furrow) }
import { reliefVolume, RELIEF_VOLUME, RELIEF_DEPTH } from '../../shading/relief-volume.js';

export function barkReal(TSL, THREE, o) {
  const { float, vec3, vec4, mat3, floor, fract, abs, max, min, mix, clamp, smoothstep, step, dot, If, Fn } = TSL, tex = reliefVolume(THREE), n = RELIEF_VOLUME.size;
  /* a lattice turned off the trunk's axis: a tile is four cells, and turned like this no row or column of them comes back up the trunk */
  const M = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0, 0.48, 0.64, 0.6);
  /*
 * where a read lands is one function in the shader (written out each time it was 2 KB); THE READ ITSELF STAYS OUTSIDE IT. three keeps the text of a laid-out Fn and puts it into every later material with the first one's names:
 * with the texture inside, the second bark built asked for a nodeUniform0 it never declared. Nothing with setLayout here may touch a texture or a uniform;
 */
  const spot = Fn(([q, k]) => { const m = M.mul(q).mul(0.25).add(k.mul(-0.31 / RELIEF_VOLUME.cells).add(0.31)).toVar('brQ'); return vec3(m.xy, fract(m.z).mul(n).add(1).add(k.mul(n + 2)).div(RELIEF_DEPTH)); }).setLayout({ name: 'bSp', type: 'vec3', inputs: [{ name: 'q', type: 'vec3' }, { name: 'k', type: 'float' }] });
  const tile = (q, k) => TSL.texture3D(tex, spot(q, k)).level(0);
  const fadeF = Fn(([x]) => float(1).sub(smoothstep(0.2, 0.62, x))).setLayout({ name: 'bFd', type: 'float', inputs: [{ name: 'x', type: 'float' }] });
  const cell = (q) => tile(q, float(RELIEF_VOLUME.cells)).toVar(), grain = (q) => tile(q, float(0)).toVar();
  const run = Fn(() => {
    const col = vec4(0).toVar('bCo'), out = vec4(0, 0, 1, 0).toVar('bOt'), A = (o.gate == null ? o.row(5) : o.row(5).mul(vec4(step(0.001, o.gate), 1, 1, 1))).toVar('brA'), B = vec4(0).toVar('brB'), C = vec4(0).toVar('brC'), D = vec4(0).toVar('brD'), p = vec3(o.p).toVar('brP'), T = vec3(o.T).toVar('brT'), px = max(float(o.px), 1e-5).toVar('bPx');
    const fade = (w) => fadeF(px.div(w));
    const y = dot(p, T).toVar('brY'), side = p.sub(T.mul(y)).toVar('brS');   /* round the trunk, and along it */
    If(abs(A.x).greaterThan(0.001), () => { B.assign(o.row(6)); C.assign(o.row(7)); D.assign(o.row(8)); });
    If(A.x.greaterThan(0.001), () => { const N = step(B.z, -0.5).toVar('brN');
      /*
 * a net fades by the bark a pixel really covers, across the trunk and along it: where the trunk turns away a pixel is several times o.px wide (a pixel facing the eye) and no longer than it, and the relief broke into dots there
 * . look: how far the eye looks along the grain. By the smooth normal, never a derivative of the position: that one jumps at every triangle's edge and the relief drew the mesh. The plates keep o.px: the pines are accepted as they are
 */
      const face = max(o.face, 0.2).toVar('bFc'), look = dot(T, TSL.normalize(TSL.cameraPosition.sub(TSL.positionWorld))).toVar('bLk'), pl = px.mul(TSL.sqrt(face.mul(face).add(look.mul(look)))).div(face).toVar('bPl'), far = px.div(A.y).toVar('bPd');
      px.mulAssign(mix(float(1), TSL.sqrt(max(float(1).sub(look.mul(look)), face.mul(face))).div(face), N));
      const pF = max(px.div(B.x), pl.div(B.y)).toVar('bPf');
      const pA = px.div(A.y).toVar('bPa'), few = min(B.x, B.y).toVar('brFw'), near = far.lessThan(0.7), pick = (a, b) => mix(float(a), float(b), N), [g1, g2, P, F] = ['brG1', 'brG2', 'brCP', 'brCF'].map((k) => vec4(0).toVar(k)), tw = vec3(0).toVar('brTw'), mean = vec3(0).toVar('brMn'), fin = vec4(0).toVar('bFn'), at = (k) => tw.add(T.mul(y.mul(k))), seeP = float(1).sub(smoothstep(pick(0.12, 0.16), pick(0.6, 0.5), far)).mul(float(1).sub(smoothstep(0.2, 0.42, pA).mul(N))).toVar('brSp');
      /* both read the same four: a net's fibres are longer than wide and lean round the trunk (B.z = -1 - twist) */
      /* a trunk tapers and bends, and a fibre a metre long was cut into scales where the surface left its cell: a leaning net is laid by the way the surface faces, as on a trunk a metre across (o.N: our engine; the grove's olive has short plates) */
      if (o.N) side.assign(mix(side, o.N.sub(T.mul(dot(o.N, T))).add(side.mul(1e-3)).normalize().mul(0.5), step(B.z, -1.001)));
      /*
 * from afar a trunk is not one flat colour: where the furrows crowd it is darker, in streaks several ridges wide and long. One read, from where the ridges begin to go to where
 * a streak is a pixel wide; by the place before the ridges are bent, so the pattern is the same on both sides of near
 */
      const wB = max(A.y.mul(3.5), 0.13), crowd = float(0).toVar('bnCr'), fir = step(C.x, 0).toVar('bnFir'); If(N.greaterThan(0.5).and(pA.greaterThan(0.12)).and(px.lessThan(wB.mul(0.4))), () => { crowd.assign(tile(side.div(wB).add(T.mul(y.div(wB.mul(5)))).add(8.1), float(0)).x.mul(fade(wB.mul(0.38)))); });
      If(near, () => { const ang = y.mul(min(B.z.add(1), 0)).div(max(TSL.length(side), 0.12)).toVar('brAng'); tw.assign(side.mul(TSL.cos(ang)).sub(TSL.cross(T, side).mul(TSL.sin(ang))));
        g1.assign(tile(at(pick(1, 0.4)).div(A.y.mul(1.7)), float(0)).mul(fade(A.y.mul(0.21)))); g2.assign(tile(at(pick(1, 0.33)).div(few.mul(pick(0.8, 0.33))).add(5.3), float(0)).mul(fade(few.mul(pick(0.1, 0.045)))));
        /* fade(w): 1 while a mark w metres wide is a few pixels, 0 once it is less than about one */
        const bend = g1.yzw.mul(A.y.mul(0.016)).add(g2.yzw.mul(few.mul(pick(0.011, 0.0045)))).mul(C.w).toVar('brW'), up = dot(bend, T).toVar('brUp'); side.assign(tw.add(bend).sub(T.mul(up))); y.addAssign(up.mul(2.5));
        P.assign(tile(side.div(A.y).add(T.mul(y.div(A.z))), float(4))); F.assign(tile(side.div(B.x).add(T.mul(y.div(B.y))).add(3.7).add(P.z.mul(pick(0.7, 0))), float(4))); });
      If(N.lessThan(0.5), () => {   /* ---- plates */
      const Y = dot(o.a, vec3(0.2126, 0.7152, 0.0722)), body = mix(o.a, vec3(Y).mul(vec3(1.17, 1.12, 1.07)), A.x).toVar('bBy'), crk = A.w.mul(2.7).toVar('brCrk');   /* crk: the share of the bark that is furrow (measured on the cell tile) */
      mean.assign(mix(mix(body, C.xyz.mul(0.9), B.z.mul(0.9)), o.b.mul(0.72), crk).mul(0.94)); out.assign(vec4(0, 0.95, float(1).sub(crk.mul(0.55)), 0));
      If(near, () => { const some = B.z, seeF = float(1).sub(smoothstep(0.05, 0.22, px.div(few))).toVar('brSf');
      const seeC = fade(A.w.mul(A.y).mul(1.8)).toVar('brSc'), seeG = fade(few.mul(0.1)).toVar('brSg'), seeL = fade(A.y.mul(0.077));   /* a furrow's and a flake gap's own width */
      const eP = P.x.add(g2.x.mul(0.02).mul(seeF)).toVar(), eF = F.x.add(g2.x.mul(0.015)), fur = mix(float(1).sub(crk), smoothstep(A.w.mul(0.3), A.w.mul(1.5).add(pA.mul(1.6)), eP), seeC).toVar('brFur'), rim = mix(float(0.7), smoothstep(A.w, A.w.add(0.13), eP), seeC).toVar('brRim');
      const gap = mix(float(0.88), smoothstep(0.01, 0.08, eF), seeG).toVar('brGap');
      const own = smoothstep(0, px.div(few).mul(1.6).add(0.02), eF).mul(seeF).toVar('brOwn');   /* a flake's own colour and height, eased over a pixel at its edge */
      /* the layers a plate's edge drops in */
      const lay = fract(eP.mul(13).add(g1.x.mul(0.3))), layer = mix(float(0.9), smoothstep(0, 0.22, lay), seeL).mul(float(1).sub(rim)).add(rim);
      const fresh = mix(some.mul(0.9), step(float(1).sub(some), F.z.min(0.9999)).mul(smoothstep(0.02, 0.05, eF)), own).mul(fur).toVar('brFr'), old = smoothstep(0.57, 0.67, F.w);
      const tone = float(0.99).add(F.w.sub(0.5).mul(0.42).add(g2.x.mul(0.2)).mul(own)).add(P.z.sub(0.5).mul(0.16)), pale = mix(D.w, step(float(1).sub(D.w), P.w.mul(0.5).add(F.z.mul(0.5)).add(0.18)), own).mul(smoothstep(-0.3, 0.5, g1.x));
      const grey = mix(body, vec3(Y).mul(vec3(1.62, 1.75, 1.72)), pale.mul(0.75)).mul(tone), edge = mix(mix(o.b, C.xyz, 0.22), grey, rim.mul(0.55).add(0.45).mul(layer.mul(0.35).add(0.65)));
      const c = mix(edge, mix(C.xyz, D.xyz, old).mul(float(0.86).add(g1.x.mul(0.12))), fresh).toVar('brC2');
      c.mulAssign(mix(0.5, 1, gap)); c.assign(mix(o.b.mul(0.72), c, fur));
      const h = fur.sub(1).add(rim.mul(0.3)).add(layer.mul(0.1)).add(F.w.mul(0.22).add(gap.mul(0.2)).sub(fresh.mul(0.3)).add(g2.x.mul(0.08)).mul(own).mul(fur));
col.assign(vec4(c, 1)); fin.assign(vec4(h.mul(B.w), float(0.96).sub(fresh.mul(0.14)), mix(0.5, 1, fur).mul(mix(0.7, 1, gap)), float(1).sub(fur))); });
    }).Else(() => {   /* ---- a net: A.x how far a furrow's width wanders, B.z -1 - twist, C = (cross cracks, the brightness from afar, swellings, ragged), D = the bark's own colour as measured (0: the tree's) */
      const age = mix(float(1), float(o.old ?? 1), fir).toVar('bnAge'), body = mix(o.a, D.xyz, step(0.0001, D.x)).toVar('bnB'), dark = g2.x.mul(mix(float(0.05), 0.35, fir)).add(mix(float(0.1), 0.52, fir));   /* a fir's plates stand apart on rough bark, not on black furrows (photos: silver fir, a stand-in for the Greek one) */
      mean.assign(body.mul(mix(float(0.92), C.y, age)).mul(crowd.mul(mix(0.2, 0.7, age)).add(1))); out.assign(vec4(0, 0.95, 0.85, 0));
      If(near, () => { F.assign(mix(vec4(F.xy, 0.5, 0.5), F, fadeF(pF.mul(2))));   /* a flake's own grey goes before the flake is two pixels wide, as on the plates: it shimmered from 10 m on */
        const g3 = grain(at(0.6).div(0.012).add(1.7)).x.toVar('bnG3');
        /* a furrow runs between two ridges and its width wanders from nothing to several times its own: where it is nothing the ridges join */
        const dim = smoothstep(0.12, 0.21, far).toVar('bnDm'), wide = A.w.mul(age).mul(max(g1.x.mul(A.x).add(1), 0.02)).toVar('bnWd'), e = P.x.add(g2.x.mul(C.w).mul(0.03)).toVar('bnE'), soft = max(wide.mul(0.4), pA.mul(dim.mul(1.4).add(1))).toVar('bnS'), rid = max(smoothstep(wide.mul(0.85).sub(soft), wide.mul(0.85).add(soft), e), float(1).sub(wide.div(pA))).toVar('bnR'), rim = mix(smoothstep(wide, wide.add(mix(0.22, 0.11, fir)).add(pA.mul(0.5)), e), 0.75, dim).toVar('bnM');
        /* a furrow thinner than a pixel darkens it by its share only (it was a full dark pixel, and shimmered) */
        /* the cracks across a ridge: shallow, uneven, never as dark as a furrow. A kind with minus here (a fir) has them, and its furrows, on an old trunk only */
        const cw = max(g1.x.mul(1.4).add(1), 0).mul(0.065).toVar('bnCw'), crk = float(1).sub(smoothstep(cw.mul(0.3), cw.add(pF.mul(1.6)), F.x)).mul(abs(C.x)).mul(age).mul(fadeF(pF.mul(5))).toVar('bnK');
        const yng = mix(0.25, 1, age), fine = g3.mul(0.6).sub(abs(g3).mul(0.9)).add(0.25).mul(fade(float(0.005))).mul(yng).toVar('bnF'), own = F.w.sub(0.5).mul(yng).toVar('bnO');
        const tone = own.mul(0.5).add(P.z.sub(0.5).mul(mix(float(0.3), 0.4, fir)).mul(dim.oneMinus())).add(g2.x.mul(0.3)).add(fine.mul(0.3)).add(0.92), pale = smoothstep(0.15, 0.75, g1.x.mul(0.5).add(F.z.mul(0.7))).mul(o.great ? fract(D.w) : D.w);
        const c = mix(body, vec3(dot(body, vec3(0.43))), pale).mul(tone).mul(rim.mul(0.4).add(0.6)).mul(float(1).sub(crk.mul(0.72)));
        col.assign(vec4(mix(body.mul(dark), c, rid), 1));
        const h = rid.sub(1).add(rim.mul(0.3)).sub(crk.mul(0.4)).add(own.mul(0.28).mul(rid)).add(g2.x.mul(0.17)).add(g1.x.mul(C.z));
        fin.assign(vec4(h.mul(B.w).add(fine.mul(0.0022)), 0.96, rid.mul(0.6).add(0.4).mul(float(1).sub(crk.mul(0.35))).mul(rim.mul(0.2).add(0.8)), float(1).sub(rid))); });
    });
      /*
 * an old oak's bark has furrows of two sizes. Its ridges are 3 cm and their furrows millimetres, under a pixel from 4 m on; this is the second size: ridges GW wide
 * between furrows some 2 cm wide, held by THEIR size in pixels, so they stand in relief to about 15 m and stay as dark grooves to 40 m. A row asks for it with 1 added to its pale; a net without it reads and draws nothing of it, and a host that never has such a row (our engine's trees) leaves `great` out and carries none of its text. The mean is kept: a far tile's colour does not change
 */
      const GW = 0.1, GF = 0.13, gm = o.great ? float(0).toVar('bnGm') : null, gh = o.great ? float(0).toVar('bnGh') : null;
      if (o.great) If(D.w.greaterThanEqual(1).and(N.greaterThan(0.5)).and(px.lessThan(GW * 0.42)), () => {
        const s0 = p.sub(T.mul(dot(p, T))), y0 = dot(p, T), w = tile(s0.div(GW * 4).add(T.mul(y0.div(GW * 9))).add(4.3), float(0)).toVar('bnGw'), e = tile(s0.div(GW).add(T.mul(y0.div(GW * 5.2))).add(w.yzw.mul(0.07)).add(9.4), float(4)).x.toVar('bnGe');
        const pg = px.div(GW).toVar('bnGp'), fw = w.x.mul(0.75).add(1).max(0.15).mul(GF).toVar('bnGf'), so = max(fw.mul(0.55), pg.mul(0.8)), see = float(1).sub(smoothstep(0.24, 0.42, pg));
        gm.assign(float(1).sub(smoothstep(fw.sub(so), fw.add(so), e)).mul(min(fw.div(pg).mul(1.6), 1)).sub(0.33).mul(see)); gh.assign(smoothstep(0, 0.4, e).sub(1).mul(0.014).mul(float(1).sub(smoothstep(0.1, 0.22, pg)))); });
      /* from afar each eases into its mean, and its relief goes when a furrow is about a pixel */
      If(near, () => { fin.x.mulAssign(float(1).sub(smoothstep(pick(0.15, 0.6), pick(0.75, 1.6), px.div(pick(A.w, 0.14).mul(A.y))))); out.assign(mix(out, fin, seeP)); col.assign(mix(vec4(mean, 1), col, seeP)); }).Else(() => { col.assign(vec4(mean, 1)); }); if (o.great) { out.x.addAssign(gh); col.xyz.mulAssign(float(1).sub(gm.mul(0.8))); out.z.mulAssign(float(1).sub(max(gm, 0).mul(0.5))); }
    }); if (o.only !== 'plates') If(A.x.lessThan(-0.001), () => {   /* ---- lines on a white skin */
      const g1 = grain(p.div(0.16)).mul(fade(float(0.02))).toVar('brG3'), g2 = grain(p.div(0.022).add(2.1)).mul(fade(float(0.0028))).toVar('brG4'), up = float(o.foot).toVar('brFt');
      const q = side.add(g1.yzw.mul(0.0011)), L = cell(q.div(A.y.mul(2.7)).add(T.mul(y.div(A.z)))), see = fade(A.z.mul(0.6)).toVar('brSl');
      const K = cell(p.div(vec3(0.3)).add(T.mul(y.div(-0.9))).add(g1.yzw.mul(0.02))), G = cell(p.div(0.13).add(T.mul(y.div(0.08))).add(2.9));   /* G: the dashes stand in groups, some bands almost bare */
      const len = float(0.1).add(L.z.mul(L.z).mul(0.4)), dash = float(1).sub(smoothstep(len.mul(0.7), len, L.y)).mul(step(mix(0.1, 0.72, G.w), L.w)).toVar('brDash');
      /* black bark: a skirt at the foot and diamonds above it */
      const skirt = float(1).sub(smoothstep(0, 1.3, up)).mul(0.62).add(step(0.45, K.w).mul(float(1).sub(smoothstep(0.5, 1.5, up))).mul(float(1).sub(smoothstep(0.3, 0.75, K.y))).mul(0.4)), dia = float(1).sub(smoothstep(0.15, 0.62, K.y)).mul(step(0.5, K.z));
      const black = smoothstep(0.42, 0.56, max(skirt, dia.mul(0.85)).add(g1.x.mul(0.22)).add(g2.x.mul(0.1))).mul(A.w).toVar('brBl');
      const bs = side.add(g2.yzw.mul(0.0007)).add(g1.yzw.mul(0.0016)).toVar(), F = cell(bs.div(0.034).add(T.mul(y.add(g1.w.mul(0.004)).div(0.085)))), scale = mix(float(0.62), smoothstep(0.02, 0.24, F.x.add(g2.x.mul(0.05))), fade(float(0.012)));
      const Q = cell(q.div(0.2).add(T.mul(y.div(0.03))).add(7.7)), curl = float(1).sub(smoothstep(0.1, 0.3, Q.y)).mul(step(0.6, Q.w)).mul(B.x).mul(see);
      const skin = o.a.mul(float(0.95).add(g1.x.mul(0.05)).add(L.w.sub(0.5).mul(0.04)).add(g2.x.mul(0.02))).toVar('brSk'); skin.mulAssign(mix(vec3(1), vec3(1.0, 0.9, 0.8), smoothstep(0.2, 0.9, g1.x).mul(0.5)));
      const line = mix(C.xyz, C.xyz.mul(0.35), smoothstep(0.45, 0.85, L.y.div(len))).mul(mix(1.9, 0.55, fract(L.w.mul(7.3)))), c = mix(skin, line, dash.mul(see)); c.toVar();
      const c2 = mix(c, vec3(0.86, 0.72, 0.58), curl.mul(0.5)), ash = smoothstep(0.35, 0.8, g2.x.add(F.z.mul(0.5)).add(g1.x.mul(0.3))), bl = mix(o.b.mul(0.35), mix(o.b.mul(float(1.5).add(F.w.mul(1.1))), vec3(0.3, 0.29, 0.26), ash.mul(0.28)), scale);
      col.assign(vec4(mix(c2.mul(mix(float(0.955), 1, see)), bl, black), 1));
      out.assign(vec4(mix(dash.mul(0.0012).mul(see).add(curl.mul(0.001)).add(g2.x.mul(0.00012)), scale.mul(0.5).add(F.z.mul(0.5)).mul(0.016).add(0.004), black), mix(float(0.55), float(0.95), max(black, dash)), mix(float(1), scale.mul(0.45).add(0.55), black), 0));
    });
    return mat3(col.xyz, out.xyz, vec3(col.w, out.w, 0));
  });
  const r = run().toVar('bRl'); return { on: r.element(2).x, col: r.element(0), h: r.element(1).x, rough: r.element(1).y, ao: r.element(1).z, crack: r.element(2).y };
}
