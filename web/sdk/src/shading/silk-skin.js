// silk-skin.js: THE SILK SKIN. One more family of the living skin (living-skin.js), for close up: strands three to four colours combed along the body's own ribs, broad bands, strands in them and hairs on those, each strand round (its own shading), its valleys deep in their own colour lining the turned-over end of a petal in a warm clear flesh, light coming through it, a dark web of veins in it dew small drops of water in patches, each with its own point of light (materials/blocks/skin.js, the wet film) ember points and short threads of light down in the valleys; off in the plain variation, a neon one turns them up A material wears it when its knob `silk` is above 0 (alien-sheets/material.js builds this family INSTEAD of its marks and its breakup noise, so the reads are paid once); at 0 nothing of it is in the shader. COST: at most seven reads (five from a few metres, one more at arm's length, one for pores when they are on) of the one baked relief volume, each with its slope, all in one branch that is skipped when a pixel is wider than a band; each scale eases off by its own size on screen first. Uniforms only. SILK_SCHEMA, SILK_KEYS, silkLike(x), silkUniforms(TSL, THREE, K) -> { U, set } silkSkin(TSL, THREE, o) -> what livingSkin gives, and base: true (its colour is the whole colour), ao (its own gaps) and glow (vec3, emission) o { U (silkUniforms), L (livingUniforms), size, uv, along, bend, thin, on }
import { reliefVolume, RELIEF_VOLUME, RELIEF_DEPTH } from './relief-volume.js';
import { bendView } from './close-detail.js'; import { veinTree, ribTilt, veinUniforms, VEIN_SCHEMA, VEIN_KEYS } from './vein-tree.js';
const num = (def, min, max, desc, plain) => ({ type: 'number', default: def, min, max, desc, plain, live: true, group: 'colour' }), col = (def, desc, plain) => ({ type: 'color', default: def, desc, plain, live: true, group: 'colour' });
export const SILK_SCHEMA = {
  silk: { ...num(0, 0, 1, 'colours combed along the ribs like strands of silk (0 the plain skin)', 'combed strands'), live: false },
  silkBands: num(2.4, 1, 8, 'how many broad bands of colour lie across a part', 'colour bands'),
  silkFine: num(3.4, 2, 8, 'how fine the strands are inside a band', 'strand fineness'),
  silkRelief: num(1, 0, 2, 'how round each strand stands', 'strand relief'),
  silkLining: num(1, 0, 1, 'the ends of the petals in a warm clear flesh', 'clear ends'),
  silkCross: num(0.8, 0.2, 1, 'where along a petal the strands turn into the clear flesh', 'where the ends begin'),
  silkBlend: num(0.32, 0.05, 1, 'over how much of the petal they turn, each strand at its own place', 'blend length'),
  silkDew: num(1, 0, 2, 'drops of water in patches', 'dew'),
  silkPores: num(0, 0, 2, 'open pores in the flesh, in patches', 'pores'),
  silkEmber: num(1, 0, 3, 'points and threads of light in the valleys', 'inner lights'),
  silkA: col('#66244f', 'the main strands (plum)', 'strands 1'), silkB: col('#22706c', 'the second strands (teal)', 'strands 2'), silkC: col('#122058', 'the deep strands (navy)', 'strands 3'), silkD: col('#96561a', 'the thin bright strands (amber)', 'strands 4'),
  ...VEIN_SCHEMA, veinAmount: { ...VEIN_SCHEMA.veinAmount, desc: 'veins branching through the clear flesh (0 none)' }, silkVein: col('#dba07c', 'the veins', 'vein colour'),
  silkHot: col('#ffc04a', 'the thinnest places, where most light comes through', 'thin places'), silkPoint: num(0.3, 0, 1, 'how much the plant\'s own point colours (Cd) tint the strands: paint, a neighbour, an effector or a field that changes them shows here', 'point colour'),
  silkClear: col('#cc7a1c', 'the clear lining', 'lining'), silkGlow: col('#ff8a3c', 'the inner lights', 'inner lights colour'),
};
export const SILK_KEYS = Object.keys(SILK_SCHEMA);
export const silkLike = (x = {}) => Object.fromEntries(SILK_KEYS.map((k) => { const d = { ...SILK_SCHEMA[k] }; delete d.group; return [k, { ...d, ...x, live: d.live }]; }));
const held = (k, v) => { const d = SILK_SCHEMA[k], x = +v; return v === undefined || v === null || v === '' || !Number.isFinite(x) ? d.default : Math.min(d.max, Math.max(d.min, x)); };
const isCol = (k) => SILK_SCHEMA[k].type === 'color';
export function silkUniforms(TSL, THREE, K = {}) {
  const U = Object.fromEntries(SILK_KEYS.map((k) => [k, TSL.uniform(isCol(k) ? new THREE.Color(K[k] ?? SILK_SCHEMA[k].default) : held(k, K[k]))]));
  return { U, set(k = {}) { for (const n of SILK_KEYS) if (k[n] !== undefined) { if (isCol(n)) U[n].value.set(k[n]); else U[n].value = held(n, k[n]); } } };
}
const GRAIN = 0, PITS = 2, BEADS = 3;
export function silkSkin(TSL, THREE, o) {
  const floorOf = TSL.floor, { Fn, If, float, vec2, vec3, vec4, mat4, fract, clamp, mix, smoothstep, length, max, min, abs, dot, cross, normalize, dFdx, dFdy } = TSL, tex = reliefVolume(THREE), n = RELIEF_VOLUME.size, U = o.U, L = o.L, on = o.on, H = float(o.size);
  const one = (x) => float(1).sub(x), along = clamp(o.along, 0, 1).toVar('csAlong'), bend = clamp(o.bend, -1, 1).toVar('csBend'), uv = vec2(o.uv), p0 = vec3(o.p ?? TSL.positionGeometry);
  const read = (r, fam) => TSL.texture3D(tex, vec3(r.xy, fract(r.z).mul(n).add(float(fam).mul(n + 2).add(1)).div(RELIEF_DEPTH))).level(0).toVar();
  const run = Fn(() => {
    /* screen derivatives first, outside the branch: the size of a pixel on the part and in the rest shape, and which way "across the ribs" and "along them" run on the surface as the eye sees it */
    const q = vec2(uv.x, along).toVar('csQ'), p = p0.div(H).toVar('csP'), fq = vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))).toVar('csFq'), fp = max(length(TSL.fwidth(p)).mul(0.7071), 1e-6).toVar('csFp');
    const C = vec3(mix(mix(U.silkA, U.silkB, 0.36), U.silkC, 0.24)).toVar('csC'), T = vec3(0).toVar('csT'), G = vec4(0).toVar('csG'), D = vec3(0).toVar('csD');   /* C colour; T tilt across, tilt along, rough; G wet, ember, lining, veil; D the drops' slope */
    const see = (x) => one(smoothstep(0.12, 0.42, x));
    /* the strands turn into the clear flesh one by one, each at its own place, over a good part of the petal; far away the same change without the strands */
    const lin = smoothstep(U.silkCross.sub(U.silkBlend.mul(0.5)), U.silkCross.add(U.silkBlend.mul(0.5)), along).mul(U.silkLining).toVar('csLin'), lip = max(smoothstep(0.985, 1, along), smoothstep(0.4965, 0.4998, abs(uv.x.sub(0.5))).mul(0.8)).mul(one(smoothstep(0.01, 0.04, fq.y))).toVar('csLip'); G.z.assign(lin); G.w.assign(1); G.x.assign(0.35);
    C.assign(mix(C, mix(vec3(U.silkClear), U.silkVein, 0.42), lin));
    If(fq.x.mul(U.silkBands).lessThan(0.14), () => {
      const w = read(vec3(q.x.mul(1.3).add(0.17), q.y.mul(1.4), 0.31), GRAIN), x = q.x.add(w.x.mul(0.011)).add(w.w.mul(0.0012)).toVar();   /* the slow field: strands lean and part, patches gather */
      const B1 = U.silkBands, B2 = U.silkBands.mul(U.silkFine), k1 = see(fq.x.mul(B1).mul(4)).toVar(), k2 = see(fq.x.mul(B2).mul(5)).toVar(), k3 = see(fq.x.mul(B2).mul(26)).toVar();
      const a = read(vec3(x.mul(B1), q.y.mul(0.42), 0.12), GRAIN), b = read(vec3(x.mul(B2), q.y.mul(0.95).add(a.x.mul(0.05)), 0.57), GRAIN), h = read(vec3(x.mul(B2).mul(3.4), q.y.mul(2.6), 0.83), GRAIN);
      { const at = along.add(b.x.mul(0.22).add(a.x.mul(0.3)).add(w.x.mul(0.2)).mul(U.silkBlend).mul(k1)); lin.assign(smoothstep(U.silkCross.sub(U.silkBlend.mul(0.22)), U.silkCross.add(U.silkBlend.mul(0.22)), at).mul(U.silkLining)); G.z.assign(lin); }
      /* which colour a strand is: the band says the family, the strand in it wanders; crisp sides, because silk lies in strands and does not blend */
      const t = a.x.mul(0.7).mul(k1).add(b.x.mul(0.62).mul(k2)).add(h.x.mul(0.1).mul(k3)).toVar(), edge = 0.17, crest = smoothstep(-0.1, 0.8, b.x).mul(k2).toVar(), val = smoothstep(0.05, 0.85, b.x.negate()).mul(k2).toVar(), hair = h.x.mul(k3).toVar(), f = vec4(0).toVar(), k4 = see(fq.x.mul(B2).mul(110)).toVar(); If(k4.greaterThan(0.01), () => { f.assign(read(vec3(x.mul(B2).mul(13), q.y.mul(17).add(h.x.mul(0.05)), 0.41), GRAIN)); f.mulAssign(k4); });   /* the finest fibres and their wrinkles, read only at arm's length */
      const c = vec3(U.silkA).toVar(); c.assign(mix(c, U.silkB, smoothstep(0.2 - edge, 0.2 + edge, t))); c.assign(mix(c, U.silkC, smoothstep(0.3 - edge, 0.3 + edge, t.negate())));
      c.assign(mix(c, U.silkD, smoothstep(0.5, 0.72, hair.mul(0.3).add(b.x.mul(0.45)).add(w.x.mul(0.5)).sub(a.x.mul(0.25))).mul(k2).mul(0.75)));
      /* round strands under a clear milky skin: the crown pale and pearly, the valley deep in its own colour (squared), never grey */
      const Y = dot(c, vec3(0.2126, 0.7152, 0.0722)); c.assign(mix(c, c.mul(1.5).add(Y.mul(0.35)), crest.mul(0.4).add(hair.mul(0.03)))); c.mulAssign(float(0.95).add(hair.mul(0.08)).add(f.x.mul(0.03)).add(crest.mul(0.35))); c.assign(mix(c, c.mul(c).mul(0.9), val.mul(0.88)));
      /* the clear flesh: broad soft cords, milky on their crowns, the light in the valleys; through it the vein tree (vein-tree.js): the veins darker and raised, the web between them lit from behind, most in the middle of a cell */
      const v0 = U.silkCross.sub(U.silkBlend.mul(0.5)).sub(0.12).toVar(), vt = veinTree(TSL, { U, u: uv.x, v: along.sub(v0).div(one(v0)), seed: o.seed ?? 0, px: fq.x }), vf = see(fq.x.div(vt.gap).mul(1.2)).mul(U.veinAmount).toVar(), vein = vt.veinmask.mul(vf).toVar(), web = mix(float(0.45), vt.veinWeb, vf).toVar(), net = vec4(0).toVar(), n1 = floorOf(U.veinTrunks.mul(3).add(1)), kn = see(fq.x.mul(n1).mul(22)).mul(U.veinNet).mul(U.veinAmount).mul(lin).toVar();   /* net: slope, mark, web of the finest net */
      If(kn.greaterThan(0.01), () => { const w3 = veinTree(TSL, { U, u: uv.x.add(0.013), v: along.sub(v0).div(one(v0)), seed: float(o.seed ?? 0).add(0.41), px: fq.x, trunks: n1, thick: U.veinThick.mul(0.8), links: float(0.85) }); net.assign(vec4(w3.slope, w3.veinmask, w3.veinWeb.sub(0.6)).mul(kn).mul(one(vein))); });
      /* the web by its thinness: red-brown beside a vein, amber, then near yellow in the thin middle, with a slow unevenness of its own; the veins are cords lying on it, paler than it, in shadow only at their foot */
      const thinK = clamp(web.mul(a.x.mul(0.35).add(w.x.mul(0.45)).add(val.mul(0.3)).sub(crest.mul(0.2)).add(0.72)).add(net.w.mul(0.35)), 0, 1).toVar(), lc = mix(mix(U.silkVein.mul(U.silkClear).mul(0.75), U.silkClear, smoothstep(0, 0.5, thinK)), U.silkHot, smoothstep(0.5, 1.05, thinK).mul(0.7)).toVar();
      lc.assign(mix(lc, U.silkB.mul(1.5), smoothstep(0.32, 0.6, t).mul(0.3))); lc.assign(mix(lc, U.silkA.mul(2.4), smoothstep(0.25, 0.7, w.x.negate().add(a.x.mul(0.3))).mul(0.18)));   /* a little blue-green and pink in the amber, from the same strands */
      lc.assign(mix(lc, U.silkVein, net.z.mul(0.4))); lc.assign(mix(lc, mix(U.silkVein, U.silkHot, U.veinLight).mul(vt.veinRound.mul(0.8).add(0.35)), vein.mul(0.85))); lc.mulAssign(mix(float(1), vein.mul(0.65).add(0.35), U.veinLight.mul(vf)));
      const mid = lin.mul(one(lin)).mul(4); c.assign(mix(c, mix(U.silkA, U.silkGlow, 0.45), mid.mul(0.6))); c.mulAssign(one(vein.mul(0.12)));   /* plum and amber mixed are brown: on its way over a strand passes through a warm rose */
      C.assign(mix(C, mix(c, lc, lin), max(k1, lin))); const lean = U.silkRelief, calm = one(lin.mul(0.7)); T.x.assign(a.y.mul(0.1).mul(k1).add(b.y.mul(0.2).mul(k2)).mul(calm).add(h.y.mul(0.035).mul(k3).mul(calm)).add(f.y.mul(0.012).mul(calm)).mul(lean)); T.y.assign(b.z.mul(0.02).mul(k2).add(h.z.mul(0.015).mul(k3)).add(f.z.mul(0.01)).mul(calm).mul(lean)); T.z.assign(val.mul(0.1).add(vein.mul(lin).mul(0.05)).add(w.x.mul(0.1)).add(h.w.mul(0.07).mul(k3)).add(a.w.mul(0.05)).sub(crest.mul(0.12)));
      T.x.addAssign(vt.slope.x.mul(vf).mul(lin.mul(0.75).add(0.25)).mul(U.veinRelief).mul(-0.85).sub(net.x.mul(0.22))); T.y.addAssign(vt.slope.y.mul(vf).mul(lin.mul(0.75).add(0.25)).mul(U.veinRelief).mul(-0.85).sub(net.y.mul(0.22)));
      const lit0 = mix(float(0.2), vt.light, vf).toVar(), lit = lit0.mul(lin).toVar();
      G.w.assign(mix(mix(0.6, 0.3, val).mul(lit0.mul(0.6).add(0.7)), mix(0.3, 1.5, lit).add(vein.mul(0.4)), lin));
      /* drops and lights share one read of the round lumps, at the size of a drop */
      const cell = 0.0065, kd = see(fp.div(cell).mul(1.4)).toVar(), d = read(vec3(p.x.mul(0.8).add(p.z.mul(0.6)), p.y.mul(0.8).add(p.x.mul(0.36)).sub(p.z.mul(0.48)), p.z.mul(0.64).sub(p.x.mul(0.48)).add(p.y.mul(0.6))).div(cell * 4), BEADS);
      const patchy = smoothstep(0, 0.55, w.x.mul(0.7).add(a.x.mul(0.4)).add(h.w.mul(0.12))), drop = smoothstep(0.42, 0.62, d.x).mul(patchy).mul(kd).mul(min(U.silkDew, 1)).toVar();
      D.assign(vec3(d.y.mul(0.8).add(d.z.mul(0.36)).sub(d.w.mul(0.48)), d.z.mul(0.8).add(d.w.mul(0.6)), d.y.mul(0.6).sub(d.z.mul(0.48)).add(d.w.mul(0.64))).mul(drop).mul(-0.3)); C.mulAssign(float(1).add(drop.mul(0.12).sub(drop.mul(d.z).mul(0.09)))); G.x.assign(mix(crest.mul(crest).mul(0.16).add(vt.veinRound.mul(vf).mul(lin).mul(0.12)).add(0.04), 2.4, drop).mul(U.silkDew.mul(0.4).add(0.6)));
      /* pores: round holes of mixed sizes, thick in some patches and none in others, dark and rich inside with a pale raised rim */
      If(U.silkPores.greaterThan(0.001), () => {
        const cp = 0.017, kp = see(fp.div(cp).mul(1.4)), o3 = read(vec3(p.x.mul(0.6).sub(p.z.mul(0.8)), p.y.mul(0.6).add(p.x.mul(0.64)).add(p.z.mul(0.48)), p.z.mul(0.36).add(p.x.mul(0.48)).sub(p.y.mul(0.8))).div(cp * 4), PITS), here = smoothstep(-0.35, 0.5, w.w.mul(0.3).add(a.x.mul(0.3)).add(w.x.mul(0.4))).mul(kp).mul(U.silkPores), hole = smoothstep(0.5, 0.95, o3.x.negate()).mul(here).min(1), ring = smoothstep(0.2, 0.45, o3.x.negate()).mul(one(smoothstep(0.45, 0.7, o3.x.negate()))).mul(here);
        C.assign(mix(C, C.mul(C).mul(0.9).add(C.mul(0.15)), hole)); C.mulAssign(float(1).add(ring.mul(0.14))); D.addAssign(vec3(o3.y.mul(0.6).add(o3.z.mul(0.64)).add(o3.w.mul(0.48)), o3.z.mul(0.6).sub(o3.w.mul(0.8)), o3.y.mul(-0.8).add(o3.z.mul(0.48)).add(o3.w.mul(0.36))).mul(here.min(1)).mul(-0.035)); G.x.mulAssign(one(hole.mul(0.8)));
      });
      /* light held in the flesh: long soft pools in the valleys, in patches, hot in the middle; a few single points */
      const patch = smoothstep(0.02, 0.7, w.x.negate().mul(0.9).add(a.x.mul(0.45)).add(0.1)), hot = smoothstep(0.2, 1.2, b.x.negate().mul(0.62).add(h.x.mul(0.6)).add(f.x.mul(0.12))).mul(patch).mul(k2).toVar(), pool = hot.mul(hot.mul(0.75).add(0.25)).toVar(), spark = smoothstep(0.3, 1.1, d.x).pow(3).mul(patch).mul(one(patchy)).mul(kd).mul(hot.mul(0.8).add(0.1));
      C.assign(mix(C, vec3(U.silkGlow).mul(0.7), pool.mul(U.silkEmber.min(1)).mul(0.6))); const grain = float(0.8).add(val.mul(0.4)).add(hair.mul(0.1)).max(0.2);   /* the web is not a pane: its light streams along the strands */
      G.y.assign(mix(pool.mul(lit0.mul(0.7).add(0.3)).add(spark.mul(0.6)), mix(thinK.mul(thinK).mul(thinK).mul(one(vein)), lit0, U.veinLight).mul(lin).mul(smoothstep(-0.7, 0.8, w.x.add(a.x.mul(0.4))).mul(0.6).add(0.2)).mul(grain).mul(U.veinGlow).add(pool.mul(one(vein)).mul(one(U.veinLight)).mul(0.5)), lin));
    });
    C.assign(mix(C, mix(C.mul(1.6), U.silkClear, 0.35), lip.mul(0.6)));   /* the edge in the petal's own colour, a little paler */
    /* across and along the ribs, on the surface, in the eye's space */
    const tilt = ribTilt(TSL, q, T);
    return mat4(vec4(C, T.z), vec4(tilt, G.x), vec4(D, G.y), vec4(G.z, G.w, one(smoothstep(0.0004, 0.004, fp)), one(smoothstep(0.002, 0.012, fp).mul(0.8))));
  });
  const r = run().toVar('silkR'), e = r.element(3), root = one(smoothstep(0.28, 0.62, along)), fold = max(bend.negate(), 0).mul(e.w), k = U.silk.mul(on);
  return {
    kind: 'silk', base: true, rim: (c0) => vec3(c0).mul(1.9),   /* the sides denser and richer, in the strand's own colour */
    colour: (c0) => { const p0c = vec3(c0), lum0 = max(dot(p0c, vec3(0.2126, 0.7152, 0.0722)), 0.004), c = r.element(0).xyz.mul(mix(vec3(1), clamp(p0c.div(lum0), 0, 3), U.silkPoint)).toVar(), d = clamp(root.mul(0.6).add(fold.mul(0.95)), 0, 0.85).mul(L.livingDrift.min(1)).toVar(), deep = mix(c, mix(c.mul(c).mul(0.5), mix(U.silkA, U.silkC, 0.4).mul(0.22), 0.55), d); return mix(vec3(c0), deep, k); },
    rough: r.element(0).w.mul(k),
    normal: (nV) => bendView(TSL, normalize(vec3(nV).sub(r.element(1).xyz.mul(k))), r.element(2).xyz.mul(k)),
    wet: { k: r.element(1).w.mul(L.livingWet).mul(on), film: float(0.85), pin: e.z, rim: L.livingWet.mul(on).mul(0.6).mul(e.w.mul(0.7).add(0.3)).mul(clamp(r.element(1).w.mul(3).add(0.4), 0, 1.4)) },
    veil: mix(vec3(1), vec3(e.y).mul(one(fold.mul(0.6))), k).toVar('silkVeil'),
    light: float(1).add(L.livingLight.mul(on).mul(o.thin.mul(0.4).add(e.x.mul(0.4)))),
    ao: one(clamp(r.element(0).w.add(0.05).div(0.12), 0, 1).mul(k).mul(0.6)),   /* the gaps between strands, for the light of the sky */
    glow: mix(vec3(U.silkGlow), vec3(U.silkHot), r.element(2).w.mul(r.element(2).w).mul(0.8).min(0.6)).mul(r.element(2).w.mul(r.element(2).w.mul(1.1).add(0.22))).mul(U.silkEmber).mul(k),
  };
}
